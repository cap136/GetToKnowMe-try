# Get to Know Me

A "this or that" get-to-know-you site. Answers open up follow-up questions about what someone picked (like "Making things" → "What do you like to make?" → "Show us some of your art!"), then it moves on to the next big question. People can also upload photos of their art, paste links to videos and songs, and write notes. At the end they get an "All about me" page they can print.

- `index.html` + `play.js`: the survey people fill out. `?s=<survey id>` opens one survey; `&preview=1` is a preview that saves nothing.
- `builder.html` + `builder.js`: the builder. Tap words to change them, drag cards and choices to move them, tap a question's type to open its settings box (drag it, shrink it, tap off to close). Each choice has a "+ follow-up" so you can branch from any answer. Everything saves as you go. Responses tab shows each person's page, Results (counts for each choice), and a CSV download.
- `common.js`: shared code, question types, and the two starter surveys (Get to Know Me for students, Staff Interest Survey).
- `apps-script/Code.gs`: the Google Sheet script. Tabs: Settings (Editor PIN), Surveys, Questions (easy-to-read list), Responses, Answers, Uploads. Photos go to the Drive folder "Get to Know Me – Uploads".
- `config.js`: the settings for this copy: the sheet link (`api`), copy code, title and organization.

## Copies
- **Main** (`cap136/GetToKnowMe`): the original. Changes go here first.
- **Try** (`cap136/GetToKnowMe-try`): Caitlin's copy to try it out herself.
- Organization copies: copy the repo as `GetToKnowMe-gkNN`, give it its own Google Sheet (builder > Settings > "Show me how to connect a sheet"), and set `copy`, `org` and `api` in `config.js`. Track them in the All Demos sheet.

Without a sheet link, surveys and answers save on the device only. Emojis are off unless turned on in the builder's Settings.
