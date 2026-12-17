# /data: seed and demo data

Every file here is either:

- **demo data**: hand-entered for the hackathon demo, labelled `"demo_data": true` and shown as "demo data" in the app, or
- **reference data**: real, sourced facts (for example district coordinates or emergency numbers), each with its source and the date it was checked.

Nothing in this folder is presented as live official data.

## Files

- `districts.json`: reference data, the districts SnowHelp covers.
- `demo-roads.json`: **demo data**, hand-entered road scenarios.
- `coverage-gaps.json`: reference data, mobile signal gaps measured by TRAI drive tests (source and date inside).
- `routes.json`: reference data, the main winter routes and which SnowHelp districts each passes through. Districts SnowHelp does not cover are listed under `not_covered`, never guessed.
