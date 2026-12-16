from pathlib import Path
import sys

from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

ROOT = Path(__file__).resolve().parent
BACKEND = ROOT / "backend"
DIST = ROOT / "frontend" / "dist"

sys.path.insert(0, str(BACKEND))

from app.main import app  # noqa: E402

if (DIST / "assets").is_dir():
    app.mount("/assets", StaticFiles(directory=DIST / "assets"), name="frontend-assets")
if (DIST / "images").is_dir():
    app.mount("/images", StaticFiles(directory=DIST / "images"), name="frontend-images")


@app.get("/", include_in_schema=False)
def frontend_index():
    return FileResponse(DIST / "index.html")


@app.get("/{path:path}", include_in_schema=False)
def frontend_routes(path: str):
    candidate = (DIST / path).resolve()
    if candidate.is_relative_to(DIST.resolve()) and candidate.is_file():
        return FileResponse(candidate)
    return FileResponse(DIST / "index.html")
