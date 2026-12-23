<p align="center">
  <img src="staticfiles/logo/adam_logo.png" alt="ADAM" width="180" />
</p>

<h1 align="center">ADAM</h1>

<p align="center">
  <strong>Adaptive Daily Action Manager.</strong><br />
  A productivity companion built for ADHD brains. It takes planning, sorting, and remembering off your plate so you can focus on doing the work.<br />
  <a href="https://adam.geoffreynyaga.com">See the full overview on the web</a>
</p>

---

## Where ADAM lives

| Surface | Folder | What it does |
| --- | --- | --- |
| **Web app and API** | [`ADAM/`](ADAM/), [`ui/`](ui/) | Morning War Room brief, tasks, focus timer, calendar, notes, relationship map, mood, finance, GitHub tracking, and reports. |
| **Mobile app** | [`NATIVE/`](NATIVE/) | iOS and Android companion built with Expo for voice capture and daily tasks. |
| **Browser extension** | [`BROWSER/`](BROWSER/) | Chrome, Brave, and Edge extension to send any tab, link, or highlighted text into ADAM. |
| **Terminal CLI** | [`cli/`](cli/) | Capture quick notes, list today's tasks, or pipe full plans from the command line. |

---

## Sound familiar?

- You opened **12 tabs** to do one thing and ended up reading about the **history of concrete**.
- You know exactly what needs doing, and **starting it** is the entire problem.
- Meetings, memos, reviews, and emails all feel equally urgent in your head at once.
- You spent **30 minutes figuring out what to work on** instead of working on it.
- You had a great idea in the shower, and now it is gone.

Most productivity tools treat those moments as a willpower problem. ADAM handles the setup work ahead of time: morning briefings, single-task focus, 3-second voice and text capture, separate contexts for work and personal life, and relationship nudges. Visit [adam.geoffreynyaga.com](https://adam.geoffreynyaga.com) for the full feature walkthrough.

---

<details>
<summary><strong>ADHD research behind ADAM</strong></summary>

ADAM is not a medical tool, but its architecture is grounded in ADHD behavioral research:

- **Starting and sorting come first:** The core bottleneck is task initiation, choosing between competing priorities, and holding items in working memory. ADAM prepares a morning brief ahead of time, caps task estimates at two hours so big work gets split, and keeps capture under three seconds.
- **One timeline for mood and energy:** Emotions carry across work, focus, and spending, and feeling anxious-wired needs a different plan from feeling drained-flat. ADAM logs mood and energy separately alongside focus sessions, meetings, and expenses, including social triggers like feeling rejected, criticized, or dismissed.
- **Time blindness guardrails:** Distractions are timestamped to the minute (separating quick interruptions from getting pulled deep into the wrong task), and future time budgets adjust based on how long similar work actually took.

Full rationale and citations (Russell Barkley, Thomas Brown, James Russell, William Dodson, Peter Gollwitzer, Marta Toplak, and Saul Shiffman) are in [claude/research/adhd-foundations.md](claude/research/adhd-foundations.md).

</details>

<details>
<summary><strong>What ADAM deliberately leaves out</strong></summary>

- **No shame or fake cheerleading:** No "you missed", "you failed", broken-streak guilt, or pep-talk banners.
- **No visual clutter:** Paper-and-ink interface ([design.md](design.md)) so the active action stands out clearly.
- **No autopilot over your voice:** Drafted messages always wait for your review before sending.
- **No pseudo-clinical tracking:** No periodic mental-health surveys, smartwatch guesswork, or diagnostic claims.

</details>

---

## Running it locally

Requires Python 3.12+, PostgreSQL with PostGIS, Redis, Node.js with `pnpm`, and an Anthropic API key.

**Backend and background jobs:**

```bash
python -m venv venv && source venv/bin/activate
pip install -r requirements.txt
python manage.py migrate
python manage.py runserver
```

Add a `.env` file in the repo root with `SECRET_KEY`, `DATABASE_NAME`, `DATABASE_USER`, `DATABASE_PASSWORD`, `TEST_DATABASE_NAME`, and `ANTHROPIC_API_KEY`. For scheduled briefings and sync jobs, run `celery -A ADAM worker -l info` and `celery -A ADAM beat -l info`.

**Web interface:**

```bash
cd ui && pnpm install && pnpm run dev
```

Open `http://localhost:8000` for the landing page, `/ui/` once signed in, or `/api/schema/` for API docs.

**Optional clients:**

- **Mobile:** `cd NATIVE && pnpm install && npx expo start`
- **Browser extension:** Load [`BROWSER/`](BROWSER/) unpacked. See [BROWSER/README.md](BROWSER/README.md).
- **Terminal CLI:** Symlink `cli/adam` onto your `PATH`. See [cli/README.md](cli/README.md).

### Further reading

- [design.md](design.md): Paper-and-ink design system and voice rules.
- [claude/research/adhd-foundations.md](claude/research/adhd-foundations.md): Behavioral research behind the data model.
- [claude/README.md](claude/README.md): Map of product specs, workflows, and architecture docs.
