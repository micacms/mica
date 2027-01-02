# Texts for TestFlight

App Store Connect needs these texts before Apple checks a version for testers outside the team. Each language of the test information has its own description. The name and the phone number of the contact for Apple are not in this repository.

| Field | Value |
| --- | --- |
| Feedback email | app@mica.build |
| Marketing URL | https://mica.build/app/ |
| Privacy policy URL | https://mica.build/app/privacy/ |
| Sign-in required | No |

## Description

### English

> Mica is the editor for websites built with Astro. This app puts it in your pocket: change texts, photos and entries on your iPhone, also without a network, and publish them to your project on GitHub or GitLab.
>
> No website with Mica yet? Choose "Try the demo" on the first screen. The demo needs no account and no network, and everything stays on your iPhone.
>
> The app is a public beta. What you publish from your own project goes to your real website.

### German

> Mica ist der Editor für Websites mit Astro. Mit dieser App hast du ihn in der Tasche: Ändere Texte, Fotos und Einträge auf dem iPhone, auch ohne Netz, und veröffentliche sie in deinem Projekt auf GitHub oder GitLab.
>
> Noch keine Website mit Mica? Wähle auf dem ersten Bildschirm «Demo ausprobieren». Die Demo braucht kein Konto und kein Netz, und alles bleibt auf deinem iPhone.
>
> Die App ist eine öffentliche Beta. Was du aus deinem eigenen Projekt veröffentlichst, kommt auf deine echte Website.

## What to test

### English

> New in this version:
>
> - Your website does not show a change? "Publish again" on the status page starts its update again.
> - With the GitHub sign-in, your changes now carry the address of your GitHub account. Before, hosts such as Vercel could block them.
> - The ID of a new entry comes from its whole title.
> - Before you finish a new entry, you see what each open field is for.
> - The preview of an entry without a page of its own shows the nearest page, and says so.
>
> What to try: start with the demo, or connect your own website. It needs Mica 0.18 or newer. You can look at an older one, but not change it.
>
> - Change a text and a photo, and publish them.
> - Add a new entry, also from a photo in the share menu.
> - Open the preview of a page, tap a text, and change it. The demo has a preview. Your own website needs Mica 0.19 and a job in its CI for it: https://mica.build/docs/iphone/
> - Move a few entries, such as the projects of the demo. Does it work on the first try?
> - Turn on airplane mode, change something, and publish it later.
> - Do you find everything? Which step takes too many taps?
>
> Send your feedback with a screenshot in TestFlight, or write to app@mica.build.

### German

> Neu in dieser Version:
>
> - Deine Website zeigt eine Änderung nicht? «Nochmals veröffentlichen» auf der Statusseite startet ihre Aktualisierung neu.
> - Mit der GitHub-Anmeldung tragen deine Änderungen jetzt die Adresse deines GitHub-Kontos. Vorher konnten Dienste wie Vercel sie blockieren.
> - Die ID eines neuen Eintrags kommt aus dem ganzen Titel.
> - Bevor du einen neuen Eintrag abschliesst, siehst du, wofür jedes offene Feld da ist.
> - Hat ein Eintrag keine eigene Seite, zeigt die Vorschau die nächste passende Seite und sagt es dir.
>
> Was du ausprobieren kannst: Beginne mit der Demo, oder verbinde deine eigene Website. Sie braucht Mica 0.18 oder neuer. Eine ältere kannst du anschauen, aber nicht ändern.
>
> - Ändere einen Text und ein Foto, und veröffentliche beides.
> - Erstelle einen neuen Eintrag, auch aus einem Foto über das Teilen-Menü.
> - Öffne die Vorschau einer Seite, tippe auf einen Text, und ändere ihn. Die Demo hat eine Vorschau. Deine eigene Website braucht dafür Mica 0.19 und einen Job in ihrer CI: https://mica.build/docs/iphone/
> - Verschiebe ein paar Einträge, zum Beispiel die Projekte der Demo. Klappt es beim ersten Versuch?
> - Schalte den Flugmodus ein, ändere etwas, und veröffentliche es später.
> - Findest du alles? Wo brauchst du zu viele Schritte?
>
> Schick deine Rückmeldung mit einem Bildschirmfoto in TestFlight, oder schreib an app@mica.build.

## Notes for the review

> You need no account to check the app. Choose "Try the demo" on the first screen. The demo is a complete website with pages, projects, posts, translations and images. You can use all functions for editing with it, and also Publish. The demo sends nothing to a server.
>
> What the app is: an editor for people who have a website built with Astro and the open-source software Mica (https://mica.build). The content of such a website is in the person's own project on GitHub or GitLab. The app downloads this content, shows forms for it, and sends the changes back.
>
> Sign-in: the app has no accounts of its own. To connect a website, a person signs in to GitHub on GitHub's own page, or adds a key that the app makes to the project on GitHub or GitLab. The app uses this access only to read and change the content of the projects that the person chose. It is not a sign-in to Mica.
>
> Code: all functions of the app are in the app. It includes a JavaScript file that contains the rules for the forms.
>
> Preview: the app can show a page of the person's own website with the changes that are not published yet. For this, it gets the page templates of that website, which are HTML, CSS and JavaScript, from the person's own project, and runs them only in WebKit (WKWebView), as a browser does with a website. The templates make the pages of that website and nothing else. The part that makes the pages has no network. The page on the screen can load only from the app and from the services that the website names, such as a map. A link to another website opens in the browser after a tap, or after the app asked. The page can tell the app only that it is ready and which text or image a person tapped, so that the app opens the form for it. The templates do not change or add a function of the app. In the demo, the templates are part of the app: tap "Preview the website" to see it.
>
> Data: we collect no data, and there is no tracking. The camera and the location are used only when a person takes a photo, looks for entries nearby or chooses a place. Translations and descriptions of images come from the models of iOS on the device.
>
> Encryption: the app uses only the encryption of iOS for HTTPS and SSH connections.
