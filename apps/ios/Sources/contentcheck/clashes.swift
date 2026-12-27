import MicaContent

func clashes(_ outcome: Outcome) -> [Clash] { if case .conflict(let all) = outcome { all } else { [] } }

extension Workspace {
    /// The same answer for each document in conflict.
    @discardableResult func publish(all winner: Winner) async -> Outcome {
        await publish(Dictionary(uniqueKeysWithValues: outcome.map(clashes)?.map { ($0.id, winner) } ?? []))
    }
}

/// Two people changed two documents. Each one gets its own answer, and an answer counts only for what the person saw.
@MainActor func twoClashes(_ site: Workspace, price: () throws -> Node, onHost: (String) -> String, somebodyElse: (String, String, String) throws -> Void)
    async throws
{
    let men = try site.editor(site.parts.first { $0.name == "pricing" }!, "men")
    let home = try site.editor(site.parts.first { $0.name == "home" }!, nil)
    let anyPrice = #""price": *"?[0-9.]+"?"#
    let anyLine = #""tagline": "[^"]*""#
    try somebodyElse("pricing/men/index.json", anyPrice, #""price": 77"#)
    try somebodyElse("home/index.json", anyLine, #""tagline": "Their line""#)
    men.set(try price(), 78.0)
    men.save()
    _ = home.set(all(home.form.nodes).first { $0.id == "hero.tagline" }!, "My line")
    home.save()
    let first = clashes(await site.publish())
    expect(
        "two documents in conflict are two questions",
        first.map(\.id).sorted() == ["content/home", "content/pricing/men"] && first.allSatisfy { $0.changes.count == 1 && $0.remover == nil }, "\(first)")
    let half = clashes(await site.publish(["content/home": .mine]))
    expect(
        "one answer is not enough, and nothing goes out", half.map(\.id) == ["content/pricing/men"] && onHost("home/index.json").contains("Their line"),
        "\(half)")
    _ = await site.publish()
    // Somebody publishes again while the person still decides
    try somebodyElse("home/index.json", anyLine, #""tagline": "Their newer line""#)
    let late = clashes(await site.publish(["content/home": .mine, "content/pricing/men": .theirs]))
    expect(
        "an answer to an older version does not count",
        late.first { $0.id == "content/home" }?.changes.first?.before == "Their newer line" && onHost("home/index.json").contains("Their newer line"), "\(late)"
    )
    let end = await site.publish(["content/home": .mine, "content/pricing/men": .theirs])
    expect(
        "each document has the version that the person chose",
        end == .published && onHost("home/index.json").contains("My line") && onHost("pricing/men/index.json").contains(#""price": 77"#) && site.waiting == 0
            && site.drafts.isEmpty, "\(end)")
}
