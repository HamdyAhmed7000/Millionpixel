# Movie and series stories

The public pages are `/ar/movie-stories`, `/en/movie-stories`, `/ar/series-stories` and `/en/series-stories`. Lists load 12 stories at a time as visitors scroll. A Load more button is also available. Each series has expandable seasons and episodes.

In Content management, select Movie Stories or Series Stories. Movie forms include the English title and release year. Series forms support separate episode text under each season. Save drafts while preparing stories, and publish when the cover, description and episode content are complete.

In Site settings, use Movie and series ordering to assign an internal numeric order. Lower values appear first. Leaving gaps such as 10, 20 and 30 makes it easier to insert a new title. Entries without an order follow ordered entries, sorted by release year and publication date. The order is not returned in public story data.

## Database and deployment

Apply `screen-library.sql` to the CellTalk Supabase project after the existing `cinema-pages.sql` and `site-operations.sql` setup. It adds metadata columns, a private series table, an access-controlled API and the series section setting. Existing movie records are retained. Their English names, years and custom order can be filled in from the admin panel.

Deploy the updated frontend after the database change. The Vercel configuration includes the series routes.
