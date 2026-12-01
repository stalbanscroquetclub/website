# St Albans Croquet Club website

A simple static website. All content is plain Markdown and YAML files in `src/`.
Club volunteers edit it through a web form at **/admin/** – no coding needed.

## For editors

Go to `https://www.stalbanscroquet.co.uk/admin/`, log in with GitHub, and pick
what you want to change from the left-hand menu:

| To change… | Use… |
|---|---|
| A news item | **News** → New News item |
| A match result or report | **Match reports** → New Match report |
| Next year's competitions | **Seasons** → New Season (the newest season becomes "current" automatically) |
| Booking, Resources, Find us etc. | **Pages** |
| Club sessions and dates | **Club information → Calendar and club sessions** |
| Committee contacts | **Club information → Contacts** |
| Home page text, photos, notice box, menu | **Club information** |

Press **Publish**. The site rebuilds itself and the change is live within a minute or two.

## For whoever looks after the site

- Built with [Eleventy](https://www.11ty.dev/) (v3). Editing screens are [Sveltia CMS](https://github.com/sveltia/sveltia-cms), configured in `src/admin/config.yml`.
- Run locally: `npm install`, then `npm start` and open http://localhost:8080.
- Try the editor locally without GitHub: run `npm start`, open http://localhost:8080/admin/ in Chrome or Edge and choose **Work with Local Repository**, then pick this folder. Edits are saved straight to the files here.
- `npm run build` writes the finished site to `_site/`.

### Where things live

```
src/
  _data/          site.yaml, home.yaml, calendar.yaml, contacts.yaml, gallery.yaml
  news/YYYY/      one Markdown file per news item  -> /news/YYYY/slug/
  matches/YYYY/   one file per inter-club match    -> shown on /matches/YYYY/
  seasons/        one file per year: intros for the matches and tournaments pages
  pages/          other pages                      -> /page-name/
  _includes/      page templates
  css/style.css   all styling (colours at the top)
  admin/          the editor (config.yml says which forms editors see)
  _redirects      old Wix addresses -> new pages
```

### Hosting

Any static host works. Build command `npm run build`, output folder `_site`.
`netlify.toml` is included for Netlify; on Cloudflare Pages set the same two values.
Keep the domain, GitHub organisation and hosting account under a club email address.

### Each new season

1. In the editor, add a new **Season** for the year.
2. Update **Calendar and club sessions** (season, sessions, dates).
3. Clear or update the home page **notice**.
Old seasons stay in the archive automatically.
