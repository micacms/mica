"""A small Git LFS server for check-lfs.sh. The file `mode` in its folder makes it fail in one way:
drop: it closes the connection during an upload. full: it has no space. expired: it refuses the access once. wrong: it sends other bytes."""
import http.server, json, pathlib, socket, sys

port, folder = int(sys.argv[1]), pathlib.Path(sys.argv[2])
mode_file = folder / "mode"


class Handler(http.server.BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def mode(self):
        return mode_file.read_text() if mode_file.exists() else ""

    def answer(self, code, body=b"", kind="application/vnd.git-lfs+json"):
        body = body if isinstance(body, bytes) else json.dumps(body).encode()
        self.send_response(code)
        self.send_header("Content-Type", kind)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def allowed(self):
        if self.headers.get("Authorization") == "Basic check":
            return True
        self.answer(401, {"message": "No access"})
        return False

    def file(self, oid):
        return folder / oid

    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        if not self.allowed():
            return
        if self.mode() == "expired":
            mode_file.unlink()
            return self.answer(401, {"message": "Expired"})
        if self.path == "/lfs/verify":
            ok = self.file(body["oid"]).exists() and self.file(body["oid"]).stat().st_size == body["size"]
            return self.answer(200 if ok else 404, {})
        objects = []
        for one in body["objects"]:
            here, found = f"http://127.0.0.1:{port}/lfs", self.file(one["oid"]).exists()
            action = lambda path: {"href": f"{here}/{path}", "header": {"Authorization": "Basic check"}}
            if body["operation"] == "download":
                one |= {"actions": {"download": action(one["oid"])}} if found else {"error": {"code": 404, "message": "Object does not exist"}}
            elif not found:
                one |= {"actions": {"upload": action(one["oid"]), "verify": action("verify")}}
            objects.append(one)
        self.answer(200, {"transfer": "basic", "objects": objects})

    def do_PUT(self):
        if not self.allowed():
            return
        size = int(self.headers["Content-Length"])
        if self.mode() == "drop":
            self.rfile.read(size // 2)
            self.close_connection = True
            return self.connection.close()
        data = self.rfile.read(size)
        if self.mode() == "full":
            return self.answer(507, {"message": "No space"})
        self.file(self.path.split("/")[-1]).write_bytes(data)
        self.answer(200)

    def do_GET(self):
        if not self.allowed():
            return
        data = self.file(self.path.split("/")[-1]).read_bytes()
        self.answer(200, bytes(len(data)) if self.mode() == "wrong" else data, "application/octet-stream")


# The server asks for the name of its address before it listens. On a Mac of GitHub, that takes longer than the app waits.
socket.getfqdn = lambda name="": name
http.server.ThreadingHTTPServer(("127.0.0.1", port), Handler).serve_forever()
