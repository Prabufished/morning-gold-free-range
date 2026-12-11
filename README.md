# Morning Gold Free Range

Website for a free-range egg farm at 46 Ryall Road, Paeroa, New Zealand.
Vite + React + TypeScript + Tailwind CSS v4.

Live: https://morning-gold-free-range.vercel.app

## Run and build

```powershell
npm install
npm run dev
npm run build
```

## Deploy

```powershell
npm run build; cd dist; vercel deploy --prod --project morning-gold-free-range
```

## Where things are

| Path | What it is |
|---|---|
| `src/App.tsx` | The page: hero, shop, order builder, visits, FAQ. `WA_NUMBER`, `ADDRESS` at the top. |
| `src/components/originkit/ui/glyph-meadow.tsx` | Originkit "Glyph Meadow" background, used unchanged. |
| `src/components/ChickenLayer.tsx` | Glyph hens that wander, peck and lay eggs over the meadow. |
| `src/components/RangeFlight.tsx` | 3D scroll fly-through, "A day on the range". |
| `public/photos/` | Farm photos (webp). Prompts in `PHOTO-PROMPTS.md`. |
| `public/og.jpg` | Link-preview image (1200x630). |
