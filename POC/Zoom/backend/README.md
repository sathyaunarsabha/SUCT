# Backend (Python / FastAPI)

This folder is a **Python** application. It intentionally has no `package.json`, and `npm`
is not used here. Running `npm` in this directory produces:

```text
npm error enoent Could not read package.json
```

## Run it

From the project root (`POC/Zoom`):

```powershell
npm run dev:backend
```

Or directly:

```powershell
cd POC\Zoom\backend
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
```

If `.venv` does not exist yet:

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
Copy-Item .env.example .env
```

Run the tests:

```powershell
.\.venv\Scripts\python.exe -m pytest
```

See the [project README](../README.md) for Zoom credentials, configuration, and the full
API reference.
