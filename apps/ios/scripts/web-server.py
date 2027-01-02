"""A small Git host over HTTP for check-web.sh, which answers as GitHub does: the project site.git in its folder, Git LFS, and the pages of the sign-in.
A file in the folder changes what it says. readonly: the person cannot write. silent: it says nothing. signedout: it does not know the person."""
import base64, gzip, hashlib, http.server, json, os, pathlib, socket, subprocess, sys, time, urllib.parse

port, folder = int(sys.argv[1]), pathlib.Path(sys.argv[2])
here, token = f"http://127.0.0.1:{port}", "ghu_check"
large = folder / "lfs"
large.mkdir(exist_ok=True)


class Handler(http.server.BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, *_):
        with open(folder / "web.log", "a") as log:
            log.write(f"{self.command} {self.path.split('?')[0]}\n")

    def answer(self, code, body=b"", kind="application/json", **headers):
        body = body if isinstance(body, bytes) else json.dumps(body).encode()
        self.send_response(code)
        for name, value in ({"Content-Type": kind, "Content-Length": str(len(body))} | {k.replace("_", "-"): v for k, v in headers.items()}).items():
            self.send_header(name, value)
        self.end_headers()
        self.wfile.write(body)

    def body(self):
        data = self.rfile.read(int(self.headers.get("Content-Length") or 0))
        return gzip.decompress(data) if self.headers.get("Content-Encoding") == "gzip" else data

    def has(self, name):
        return (folder / name).exists()

    def is_known(self):
        kind, _, value = (self.headers.get("Authorization") or "").partition(" ")
        if kind == "Basic":
            value = base64.b64decode(value).decode().removeprefix("x-access-token:")
        return value == token and not self.has("signedout")

    def handle_any(self):
        url = urllib.parse.urlsplit(self.path)
        asked = dict(urllib.parse.parse_qsl(url.query))
        body = self.body()
        if url.path.startswith("/login/oauth/") or url.path.startswith("/applications/"):
            return self.sign_in(url.path, asked, body)
        if url.path.startswith("/apps/"):
            (folder / "installed").touch()
            return self.answer(302, Location="build.mica.app://github?setup_action=install&installation_id=1")
        if url.path.startswith("/files/"):
            return self.file(url.path.split("/")[-1], body)
        if not self.is_known():
            text = b"" if self.path.startswith("/user") else b"Invalid username or token. Password authentication is not supported for Git operations.\n"
            return self.answer(401, text, "text/plain", WWW_Authenticate='Basic realm="GitHub"')
        if url.path.startswith("/user"):
            return self.person(url.path, asked)
        if url.path.endswith("/info/lfs/objects/batch"):
            return self.batch(json.loads(body))
        if "/site.git/" in url.path:
            return self.git(url, asked, body)
        self.answer(404, b"Repository not found.\n", "text/plain")

    do_GET = do_POST = do_PUT = do_DELETE = handle_any

    # The sign-in

    def sign_in(self, path, asked, body):
        if path == "/login/oauth/authorize":
            (folder / "challenge").write_text(asked["code_challenge"])
            back = urllib.parse.urlencode({"code": "once", "state": asked["state"]})
            return self.answer(302, Location=f"{asked['redirect_uri']}?{back}")
        if path == "/login/oauth/access_token":
            sent = dict(urllib.parse.parse_qsl(body.decode()))
            challenge = base64.urlsafe_b64encode(hashlib.sha256(sent["code_verifier"].encode()).digest()).decode().rstrip("=")
            is_right = sent["code"] == "once" and sent["client_secret"] == "check-secret" and challenge == (folder / "challenge").read_text()
            if not is_right:
                return self.answer(200, {"error": "bad_verification_code", "error_description": "The code passed is incorrect or expired."})
            (folder / "signedout").unlink(missing_ok=True)
            return self.answer(200, {"access_token": token, "token_type": "bearer", "scope": ""})
        is_app = self.headers.get("Authorization") == "Basic " + base64.b64encode(b"check-id:check-secret").decode()
        if self.command == "DELETE" and path == "/applications/check-id/token" and is_app and json.loads(body)["access_token"] == token:
            (folder / "signedout").touch()
            return self.answer(204)
        self.answer(404, {"message": "Not Found"})

    def person(self, path, asked):
        """Two installations, and more projects than one page has."""
        page, size = int(asked.get("page", 1)), int(asked.get("per_page", 30))
        part = lambda all: all[(page - 1) * size : page * size]
        project = lambda name, day, push=True: {"full_name": name, "pushed_at": f"2026-12-{day:02}T10:00:00Z", "archived": False, "permissions": {"push": push}}
        if path == "/user":
            return self.answer(200, {"id": 7, "login": "alex", "name": "Alex Example"})
        if path == "/user/installations":
            ids = [1, 2] if self.has("installed") else []
            return self.answer(200, {"total_count": len(ids), "installations": part([{"id": one, "app_slug": "check"} for one in ids])})
        if path == "/user/installations/1/repositories":
            all = [project("alex/site", 28), project("alex/reads-only", 27, False), project("alex/old", 1) | {"archived": True}]
        else:
            all = [project(f"studio/project-{n}", 1 + n % 20) for n in range(110)]
        self.answer(200, {"total_count": len(all), "repositories": part(all)})

    # Git, as git-scm.com/docs/git-http-backend says

    def git(self, url, asked, body):
        service = asked.get("service") or url.path.split("/")[-1]
        if self.has("silent"):
            time.sleep(20)
        if self.has("readonly") and service == "git-receive-pack":
            return self.answer(403, b"Permission to alex/site.git denied to alex.\n", "text/plain")
        facts = os.environ | {
            "GIT_PROJECT_ROOT": str(folder), "GIT_HTTP_EXPORT_ALL": "1", "PATH_INFO": "/site.git/" + url.path.split("/site.git/")[1], "REMOTE_USER": "alex",
            "QUERY_STRING": url.query, "REQUEST_METHOD": self.command, "CONTENT_TYPE": self.headers.get("Content-Type") or "", "CONTENT_LENGTH": str(len(body)),
        }
        out = subprocess.run(["git", "http-backend"], input=body, env=facts, capture_output=True).stdout
        head, _, rest = out.partition(b"\r\n\r\n")
        lines = dict(line.split(": ", 1) for line in head.decode().split("\r\n"))
        self.answer(int(lines.get("Status", "200").split()[0]), rest, lines["Content-Type"])

    # Git LFS. The place of the files is another one, as with GitHub, and its access is in the address.

    def batch(self, body):
        objects = []
        for one in body["objects"]:
            found, place = (large / one["oid"]).exists(), {"href": f"{here}/files/{one['oid']}"}
            if body["operation"] == "download":
                one |= {"actions": {"download": place}} if found else {"error": {"code": 404, "message": "Object does not exist on the server"}}
            elif not found:
                one |= {"actions": {"upload": place}}
            objects.append(one)
        self.answer(200, {"transfer": "basic", "objects": objects}, "application/vnd.git-lfs+json")

    def file(self, oid, body):
        # The access to the project does not belong here.
        if self.headers.get("Authorization"):
            return self.answer(400)
        if self.command == "PUT":
            (large / oid).write_bytes(body)
            return self.answer(200)
        self.answer(200, (large / oid).read_bytes(), "application/octet-stream")


# The server asks for the name of its address before it listens. On a Mac of GitHub, that takes longer than the app waits.
socket.getfqdn = lambda name="": name
http.server.ThreadingHTTPServer(("127.0.0.1", port), Handler).serve_forever()
