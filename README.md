# matthewoke-website

Personal research website of Matthew Oke, built from the [al-folio](https://github.com/alshedivat/al-folio) Jekyll template (MIT licence).

## Preview locally

Requires Docker Desktop to be running.

```sh
docker compose up        # then open http://localhost:8080
docker compose down      # stop it
```

Edits to content files reload automatically.

## Where things are

| What | File |
| --- | --- |
| Name, description, site address, feature switches | `_config.yml` |
| Bio, photo, front-page sections | `_pages/about.md` |
| Publications and talks | `_bibliography/papers.bib` |
| News items (one file each) | `_news/` |
| CV | `_data/cv.yml` |
| Email, GitHub, LinkedIn, Scholar links | `_data/socials.yml` |
| Repositories page | `_data/repositories.yml` |

The template's own guides are in `docs/` (`QUICKSTART.md`, `CUSTOMIZE.md`, `INSTALL.md`).

## Deploy

The template deploys to GitHub Pages through the workflow in `.github/workflows/deploy.yml`; see `docs/INSTALL.md` for the steps. Set `url` in `_config.yml` to the address the site will live at.
