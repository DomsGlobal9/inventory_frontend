# ScaleEzy marketing pages: design system

For the public pages (landing, signup and anything a shop owner sees before signing in). The app keeps its own
tokens in `src/index.css`; this file only adds what the marketing pages need, built on the same brand.

Direction (7 Dec 2026, owner: "not like AI, square boxes; like Apple and the best SaaS products"): calm and
confident. One idea per screen, a big headline, the real product shown large. No card grids.
Not based on UXKIN examples (not connected): this comes from the owner's references and the app's own brand.

## Colour

| Token | Light | Dark | Role |
|---|---|---|---|
| `--m-paper` | `#FBFBF9` | `#0A0D0B` | Page background |
| `--m-paper-2` | `#F2F4EF` | `#121713` | Alternate band, behind product pictures |
| `--m-ink` | `#111712` | `#F2F5F1` | Headlines and body text |
| `--m-muted` | `#5B675E` | `#9AA59C` | Secondary text (4.5:1 or better on both papers) |
| `--m-line` | `#E3E7E1` | `#232A25` | Hairlines between sections and rows |
| `--m-primary` | `#164B1E` | `#A6D92B` | Buttons and links, one per view |
| `--m-on-primary` | `#FFFFFF` | `#0B2410` | Text on a primary button |
| `--m-band` | `#164B1E` | `#0F2A14` | The one deep green band (the counter and WhatsApp chapter) |
| `--m-lime` | `#A6D92B` | `#A6D92B` | Highlight on the green band only: never text on white |

Money in: `#1F7A3A`. Money out: `#B3261E`. Used only inside product pictures.

## Typography

One family: Inter (already loaded by the app), with tight tracking at display sizes.

| Step | Size / line | Weight | Use |
|---|---|---|---|
| Display | clamp(44px, 7vw, 88px) / 1.02, -0.035em | 650 | Hero headline only |
| H2 | clamp(32px, 4.4vw, 56px) / 1.06, -0.03em | 650 | One per chapter |
| H3 | 22px / 1.25, -0.01em | 600 | Small headings inside a chapter |
| Lead | clamp(18px, 1.6vw, 21px) / 1.5 | 400 | The line under a headline, 40 to 60ch |
| Body | 16px / 1.6 | 400 | Everything else |
| Small | 14px / 1.5 | 500 | Captions, footer |
| UI | 13px / 1.4 | 500 | Text inside product pictures |

Sentence case everywhere. No all-caps labels above headings.

## Spacing and layout

8px scale: 8, 16, 24, 32, 48, 64, 96, 128, 160. Sections: clamp(96px, 12vw, 160px) top and bottom.
Content width 1200px; text blocks 640px. Headlines are left aligned except the hero, which is centred.

## Shape and depth

Radius: 8 (buttons and inputs inside pictures), 14 (app windows, phones use 36), 999 only for the main buttons.
One shadow, for product pictures only: `0 40px 80px -32px rgba(17,23,18,.35), 0 0 0 1px var(--m-line)`.
Text sections have no boxes, borders or shadows.

## Components

- Primary button: `--m-primary` fill, 999 radius, 15px/600, 48px tall; hover darkens 8%; focus ring 2px offset 3px.
- Secondary: a text link with an underline that shows on hover. No outlined second button.
- Nav: logo left; How it works, Prices, Log in, Start free right; it hides on scroll down and comes back on scroll up.
- Chapter switcher: a row of plain words with an underline on the chosen one, never pills or tabs in boxes.
- FAQ: rows divided by hairlines, a plus sign that turns into a minus sign.
- The closing square ("Ready to know exactly what you are holding?") is kept as it is: it is the one place with
  a gradient and floating items.

## Imagery

The product, rebuilt in HTML with believable saree-shop sample data (never test data), inside a plain app window
or a phone. It follows light and dark mode. Icons: lucide, 1.5 stroke, only inside product pictures. No emoji,
stock photos or illustrations, except the floating items in the kept closing square.
