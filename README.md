# elonbass.de – Beta

Statische Website (HTML/CSS/JS, kein Baukasten, kein Build-Schritt). Inhalte kommen aus `data/`:
- `releases.json`: neuester Song (Spotify Web API, braucht Schlüssel) und beliebte Songs (Spotify-Embed, ohne Schlüssel)
- `gigs.json`: nächste Shows von Resident Advisor (Seite zeigt max. 3, Rest per Link auf RA)
- `youtube.json`: neuestes langes Video vom YouTube-Kanal (Shorts werden übersprungen). Mit `"pinned": true` bleibt ein Video fest.
Eine GitHub Action aktualisiert alles alle 6 Stunden. Logo-Effekt: `js/rd-logo.js` (WebGL2 Reaction-Diffusion).

## Einrichten (einmalig)
1. Diesen Ordner als GitHub-Repository hochladen, GitHub Pages aktivieren (Branch `main`, Ordner `/`).
2. Spotify: auf developer.spotify.com eine App anlegen (braucht ein Premium-Konto), Client ID und Secret
   im Repo unter Settings → Secrets → Actions als `SPOTIFY_CLIENT_ID` und `SPOTIFY_CLIENT_SECRET` speichern.
3. Action „Feeds aktualisieren“ einmal manuell starten und das Log prüfen.
4. Strato: im DNS der Domain `www` als CNAME auf `<github-name>.github.io` zeigen lassen, für `elonbass.de`
   die vier A-Records von GitHub Pages eintragen. In GitHub Pages die Custom Domain `www.elonbass.de` setzen.

## Hinweise
- Resident Advisor hat keine offizielle API. Das Skript nutzt den internen Endpunkt von ra.co (im Browser getestet,
  vom GitHub-Server aus noch nicht; RA kann Server blocken). Klappt es nicht, bleibt `data/gigs.json` stehen und kann von Hand gepflegt werden.
- Impressum und Datenschutz (`impressum.html`, `datenschutz.html`) müssen noch mit echtem Text gefüllt werden.
