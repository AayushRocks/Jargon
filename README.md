# Titan Training Tracker PWA

Mobile-first local-only tracker built from the extracted 12-week plan.

## Run locally

```bash
cd titan_workout_pwa
python3 -m http.server 8000
```

Open: http://localhost:8000

## Data

- data/program.json: all exercises used by the app
- data/program.csv: CSV export of the same data

## Notes

- No login.
- Logs are stored in your browser's localStorage.
- Exercise media is not included; the UI uses exercise names and muscle-group icons only.
- Weeks 5-8 repeat Weeks 1-4 with the 8-rep phase.
- Weeks 9-12 repeat Weeks 1-4 with the 5-rep phase and a treadmill cool-down entry. This pattern is visible in the later source frames.
