"""Serve both Free Ski previews and supply the browser's public Mapbox token."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
from urllib.parse import unquote, urlsplit


class PreviewHandler(SimpleHTTPRequestHandler):
    def do_GET(self):
        path = unquote(urlsplit(self.path).path)
        if path == "/mapbox-config.json":
            token = os.environ.get("MAPBOX_ACCESS_TOKEN", "")
            public = token.startswith("pk.")
            data = json.dumps({"accessToken": token} if public else {}).encode()
            self.send_response(200 if public else 503)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(data)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(data)
        elif any(segment.startswith(".") for segment in path.split("/")):
            self.send_error(404)
        else:
            super().do_GET()


if __name__ == "__main__":
    root = Path(__file__).resolve().parent
    with ThreadingHTTPServer(("127.0.0.1", 8767), partial(PreviewHandler, directory=str(root))) as server:
        print("Free Ski preview at http://127.0.0.1:8767/", flush=True)
        server.serve_forever()
