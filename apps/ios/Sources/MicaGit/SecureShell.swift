import CryptoKit
import Foundation
import NIOCore
import NIOPosix
import NIOSSH

/// One command on the Git host, over SSH, with the key of this device. The encryption is the one of iOS.
/// Each call waits for the host, so it blocks the thread.
final class SecureShell: @unchecked Sendable {
    private static let loops = MultiThreadedEventLoopGroup(numberOfThreads: 1)
    /// So much waits here for a reader. Then the host waits.
    private static let most = 4 << 20

    private let lock = NSCondition()
    private var data = ByteBuffer()
    /// What the command says about an error.
    private var words = Data()
    private var status: Int?
    private var isRunning = false
    private var isPaused = false
    /// No more data comes.
    private var isOver = false
    /// The connection is gone.
    private var isClosed = false
    /// The host has the part that `write` sent.
    private var isSent = false
    private var problem: SiteError?
    private var connection: Channel?
    private var command: Channel?

    // MARK: Calls that wait

    /// See `open`.
    func start(at door: Door, user: String, _ key: DeployKey, _ remote: Remote, _ line: String) throws {
        ClientBootstrap(group: Self.loops)
            .connectTimeout(.milliseconds(Int64(Site.patience.connect * 1000)))
            // The host speaks first, and nobody listens yet.
            .channelOption(.autoRead, value: false)
            .connect(host: door.host, port: door.port)
            // A host can have several addresses. NIO tries them at the same time and closes the slower ones, so SSH starts only on the one that won.
            .flatMapThrowing { [self] channel in
                // Nobody waits any more after a problem, such as the end of the time.
                let isLate = change {
                    connection = channel
                    return problem != nil
                }
                if isLate { return channel.close(promise: nil) }
                channel.closeFuture.whenComplete { [self] _ in
                    change {
                        if !isOver { problem = problem ?? Self.closed }
                        (isOver, isClosed) = (true, true)
                    }
                }
                let guest = Guest(user: user, key: key) { [weak self] in self?.fail(.refused("The host does not accept the key of this device.")) }
                let guardian = Guardian(remote) { [weak self] in self?.fail(.unknownHost) }
                let ssh = NIOSSHHandler(
                    role: .client(.init(userAuthDelegate: guest, serverAuthDelegate: guardian)), allocator: channel.allocator,
                    inboundChildChannelInitializer: nil)
                try channel.pipeline.syncOperations.addHandlers(ssh, Line(self))
                let made = channel.eventLoop.makePromise(of: Channel.self)
                ssh.createChannel(made) { child, _ in
                    child.eventLoop.makeCompletedFuture {
                        try child.syncOptions?.setOption(.allowRemoteHalfClosure, value: true)
                        try child.syncOptions?.setOption(.autoRead, value: false)
                        try child.pipeline.syncOperations.addHandler(Output(self, line))
                    }
                }
                made.futureResult.whenComplete { [self] in
                    switch $0 {
                    case .success(let child): change { command = child }
                    case .failure(let error): lose(error)
                    }
                }
                try channel.syncOptions?.setOption(.autoRead, value: true)
            }
            .whenFailure { [self] in lose($0) }
        try wait { isRunning && command != nil && connection != nil }
    }

    /// Puts what is there into `buffer`. Gives 0 at the end.
    func read(into buffer: UnsafeMutableRawBufferPointer) throws -> Int {
        try wait { data.readableBytes > 0 || isOver }
        return change {
            let count = data.readWithUnsafeReadableBytes { bytes in
                let count = min(bytes.count, buffer.count)
                buffer.copyMemory(from: UnsafeRawBufferPointer(rebasing: bytes.prefix(count)))
                return count
            }
            if data.readableBytes == 0 { data.clear() } else if data.readerIndex > Self.most { data.discardReadBytes() }
            if isPaused, data.readableBytes < Self.most / 2 {
                isPaused = false
                command?.read()
            }
            return count
        }
    }

    func write(_ bytes: UnsafeRawBufferPointer) throws {
        guard let command else { throw SiteError.offline("There is no connection.") }
        // In parts, so that a slow network has time for each one.
        for start in stride(from: 0, to: bytes.count, by: 1 << 16) {
            let part = ByteBuffer(bytes: bytes[start..<min(start + 1 << 16, bytes.count)])
            change { isSent = false }
            command.writeAndFlush(SSHChannelData(type: .channel, data: .byteBuffer(part))).whenComplete { [self] answer in
                if case .failure(let error) = answer { lose(error) } else { change { isSent = true } }
            }
            try wait { isSent }
        }
    }

    /// The end of the command: its status, and what it said about an error.
    func end() throws -> (status: Int?, words: String) {
        try wait { status != nil || isClosed }
        return change { (status, String(decoding: words, as: UTF8.self)) }
    }

    /// What the command said about an error so far.
    var complaint: String { change { String(decoding: words, as: UTF8.self) } }

    func stop() {
        change { problem = problem ?? .offline("The connection is closed.") }
        // Also closes the command.
        (change { connection })?.close(promise: nil)
    }

    private func wait(_ isDone: () -> Bool) throws {
        lock.lock()
        defer { lock.unlock() }
        let end = Date.now + Site.patience.answer
        while !isDone() {
            if let problem { throw problem }
            guard lock.wait(until: end) else {
                problem = .offline("The host does not answer.")
                throw problem!
            }
        }
    }

    // MARK: News from the host, on the thread of the network

    @discardableResult
    private func change<Result>(_ action: () -> Result) -> Result {
        lock.lock()
        defer {
            lock.broadcast()
            lock.unlock()
        }
        return action()
    }

    private func fail(_ new: SiteError) {
        let connection = change {
            // The first problem is the reason for the others.
            problem = problem ?? new
            return self.connection
        }
        connection?.close(promise: nil)
    }

    private static let closed = SiteError.offline("The host closed the connection.")
    private func lose(_ error: Error) { fail(error as? ChannelError == .eof ? Self.closed : .offline("\(error)")) }

    /// The connection to the host.
    private final class Line: ChannelInboundHandler {
        typealias InboundIn = Any
        private let shell: SecureShell
        init(_ shell: SecureShell) { self.shell = shell }

        func errorCaught(context: ChannelHandlerContext, error: Error) { shell.lose(error) }
    }

    /// The command and what it prints.
    private final class Output: ChannelInboundHandler {
        typealias InboundIn = SSHChannelData
        private let shell: SecureShell, line: String
        init(_ shell: SecureShell, _ line: String) { (self.shell, self.line) = (shell, line) }

        func channelActive(context: ChannelHandlerContext) {
            context.triggerUserOutboundEvent(SSHChannelRequestEvent.ExecRequest(command: line, wantReply: true), promise: nil)
            context.read()
        }

        func channelRead(context: ChannelHandlerContext, data: NIOAny) {
            let part = unwrapInboundIn(data)
            guard case .byteBuffer(var bytes) = part.data else { return }
            shell.change {
                // A host that complains without end gets no more memory.
                if part.type == .stdErr {
                    shell.words.append(contentsOf: bytes.readableBytesView.prefix(1 << 16 - shell.words.count))
                } else {
                    shell.data.writeBuffer(&bytes)
                }
            }
        }

        func channelReadComplete(context: ChannelHandlerContext) {
            let isFull = shell.change {
                shell.isPaused = shell.data.readableBytes >= SecureShell.most
                return shell.isPaused
            }
            if !isFull { context.read() }
        }

        func userInboundEventTriggered(context: ChannelHandlerContext, event: Any) {
            switch event {
            case is ChannelSuccessEvent: shell.change { shell.isRunning = true }
            case is ChannelFailureEvent: shell.fail(.refused("The host does not run this command."))
            case let end as SSHChannelRequestEvent.ExitStatus: shell.change { shell.status = end.exitStatus }
            case ChannelEvent.inputClosed: shell.change { shell.isOver = true }
            default: context.fireUserInboundEventTriggered(event)
            }
        }

        func channelInactive(context: ChannelHandlerContext) { shell.change { (shell.isOver, shell.isClosed) = (true, true) } }
        func errorCaught(context: ChannelHandlerContext, error: Error) { shell.lose(error) }
    }

    /// Offers the key once. The host asks again when it does not accept it.
    private final class Guest: NIOSSHClientUserAuthenticationDelegate {
        private let user: String, key: DeployKey, isRefused: () -> Void
        private var hasAsked = false
        init(user: String, key: DeployKey, isRefused: @escaping () -> Void) { (self.user, self.key, self.isRefused) = (user, key, isRefused) }

        func nextAuthenticationType(
            availableMethods: NIOSSHAvailableUserAuthenticationMethods, nextChallengePromise: EventLoopPromise<NIOSSHUserAuthenticationOffer?>
        ) {
            guard !hasAsked, availableMethods.contains(.publicKey) else {
                isRefused()
                return nextChallengePromise.succeed(nil)
            }
            hasAsked = true
            nextChallengePromise.succeed(.init(username: user, serviceName: "", offer: .privateKey(.init(privateKey: key.shellKey))))
        }
    }

    /// Lets the app talk only with the expected host.
    private final class Guardian: NIOSSHClientServerAuthenticationDelegate {
        private let remote: Remote, isRefused: () -> Void
        init(_ remote: Remote, isRefused: @escaping () -> Void) { (self.remote, self.isRefused) = (remote, isRefused) }

        func validateHostKey(hostKey: NIOSSHPublicKey, validationCompletePromise: EventLoopPromise<Void>) {
            let pieces = String(openSSHPublicKey: hostKey).split(separator: " ")
            if pieces.count > 1, let key = Data(base64Encoded: String(pieces[1])), remote.trusts(Data(SHA256.hash(data: key))) {
                return validationCompletePromise.succeed()
            }
            isRefused()
            validationCompletePromise.fail(SiteError.unknownHost)
        }
    }
}

extension SecureShell {
    /// What a short command prints. `command` gets the path of the repository on the host.
    static func run(on remote: Remote, _ command: (String) -> String) throws -> Data {
        // The host reads the command as a shell does.
        let path = String((URLComponents(string: remote.url)?.path ?? "").drop { $0 == "/" })
        guard !path.isEmpty, path.allSatisfy({ $0.isASCII && ($0.isLetter || $0.isNumber || "-_./".contains($0)) }), !path.hasPrefix("-") else {
            throw SiteError.refused("The path of the project has a character that is not possible: \(path)")
        }
        let shell = try open(at: remote.url, remote, command(path))
        defer { shell.stop() }
        var all = Data()
        var part = [UInt8](repeating: 0, count: 8192)
        // An answer is small: a host that sends without end gets no answer.
        while all.count <= 1 << 20 {
            let count = try part.withUnsafeMutableBytes { try shell.read(into: $0) }
            if count == 0 { break }
            all.append(contentsOf: part.prefix(count))
        }
        let end = try shell.end()
        guard end.status == 0 else { throw SiteError.answer(end.words) }
        return all
    }
}
