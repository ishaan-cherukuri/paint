// How to Play (#/how) and About / Data / Privacy (#/about). Lazy chunk. Copy is from
// docs/ABOUT_COPY.md (approved text); keep the two in sync.
import type { ComponentChildren } from 'preact'
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import type { GlassView } from '../generated/glass.ts'
import { VIEWS } from '../lib/puzzle.ts'
import { save } from '../lib/save.ts'
import { PREFIX } from '../lib/storage.ts'
import { VIEW_META } from '../lib/views.ts'
import { ArrowIcon } from '../ui/icons.tsx'
import { NEUROQUERY_NOTICE, NILEARN_NOTICE } from './notices.ts'
import './info.css'

const BASE = import.meta.env.BASE_URL
const DIVES_URL = `${BASE}dives.json`

const ODBL = 'https://opendatacommons.org/licenses/odbl/1.0/'
const NEUROSYNTH_DATA = 'https://github.com/neurosynth/neurosynth-data'

/** Outbound link: opens in a new tab, says so to screen readers. */
function Ext({ href, children }: { href: string; children: ComponentChildren }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer">
      {children}
      <span class="sr-only"> (opens in a new tab)</span>
    </a>
  )
}

function Section({ n, id, title, children }: { n: string; id: string; title: string; children: ComponentChildren }) {
  return (
    <section class="ip-sec" aria-labelledby={id}>
      <p class="ip-num" aria-hidden="true">
        {n}
      </p>
      <div class="ip-body">
        <h2 id={id}>{title}</h2>
        {children}
      </div>
    </section>
  )
}

function usePageHeading() {
  const ref = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    ref.current?.focus({ preventScroll: true })
  }, [])
  return ref
}

function Kbd({ k }: { k: string }) {
  return <kbd>{k}</kbd>
}

const KEYS: [ComponentChildren, string][] = [
  [<Kbd k="Tab" />, 'Move between the tools and the view'],
  [<>Arrow keys</>, 'Move the cursor 1 square'],
  [
    <>
      <Kbd k="Shift" /> + arrow keys
    </>,
    'Move the cursor 4 squares',
  ],
  [
    <>
      <Kbd k="Space" /> or <Kbd k="Enter" /> (hold)
    </>,
    'Paint; keep holding and use the arrows to paint a line',
  ],
  [<Kbd k="E" />, 'Switch between eraser and brush'],
  [<Kbd k="B" />, 'Brush'],
  [
    <>
      <Kbd k="[" /> and <Kbd k="]" />
    </>,
    'Smaller and bigger brush (three sizes)',
  ],
  [
    <>
      <Kbd k="Ctrl/⌘" /> + <Kbd k="Z" />
    </>,
    'Undo',
  ],
  [
    <>
      <Kbd k="Shift" /> + <Kbd k="Ctrl/⌘" /> + <Kbd k="Z" /> (or <Kbd k="Ctrl/⌘" /> + <Kbd k="Y" />)
    </>,
    'Redo',
  ],
  [<Kbd k="Esc" />, 'Leave the view'],
]

/** The three glass views side by side, with their orientation letters. */
function ViewsDiagram() {
  const [glass, setGlass] = useState<Record<string, GlassView> | null>(null)
  useEffect(() => {
    let alive = true
    import('../generated/glass.ts').then((m) => alive && setGlass(m.GLASS))
    return () => {
      alive = false
    }
  }, [])
  return (
    <figure class="ip-diagram">
      <div class="ipd-row">
        {VIEWS.map((v) => {
          const m = VIEW_META[v]
          const g = glass?.[v]
          const [t, r, b, l] = m.edges
          return (
            <div key={v} class="ipd-view" data-view={v}>
              <div class="ipd-frame">
                <div class="ipd-box" style={{ '--w': g?.w ?? 100, '--h': g?.h ?? 100 }}>
                  <span class="ipd-e ipd-t" aria-hidden="true">{t}</span>
                  <span class="ipd-e ipd-r" aria-hidden="true">{r}</span>
                  <span class="ipd-e ipd-b" aria-hidden="true">{b}</span>
                  <span class="ipd-e ipd-l" aria-hidden="true">{l}</span>
                  {g && (
                    <svg viewBox={`0 0 ${g.w} ${g.h}`} preserveAspectRatio="none" aria-hidden="true">
                      <path class="glass-detail" d={g.detail} vector-effect="non-scaling-stroke" />
                      <path class="glass-outline" d={g.outline} vector-effect="non-scaling-stroke" />
                    </svg>
                  )}
                </div>
              </div>
              <p class="ipd-cap">
                <span class="ipd-idx">{m.index}</span> {m.short} <span class="ipd-plane">{m.title.toLowerCase()}</span>
              </p>
            </div>
          )
        })}
      </div>
      <figcaption>
        Letters on the edges: S top of the head, I toward the neck, A front (nose), P back, L and R the
        brain’s left and right.
      </figcaption>
    </figure>
  )
}

export function HowToPlay() {
  const h = usePageHeading()
  return (
    <article class="ip" aria-labelledby="how-h">
      <header class="ip-head">
        <p class="kicker">Rules</p>
        <h1 id="how-h" ref={h} tabIndex={-1}>
          How to play
        </h1>
        <p class="ip-lede">
          <strong>One dive a day.</strong> Every day there are seven words from brain science, such as{' '}
          <em>fear</em> or <em>reading</em>, each with one view of the brain. Everyone gets the same seven,
          ordered from easier to harder. A new dive unlocks at midnight New York time (Eastern Time), and you
          get one try per day.
        </p>
        <p class="ip-job">
          <span class="ip-tag">Your job</span> Paint where brain-imaging studies report activity for each
          word. You have 30 seconds per word.
        </p>
      </header>

      <Section n="01" id="how-views" title="The three views">
        <p>
          Each word comes with one of three see-through (“glass”) pictures of the brain. Each picture
          squashes the whole brain flat, the way an X-ray does, so a spot deep inside still shows up.
        </p>
        <ViewsDiagram />
        <ul class="ip-list">
          <li>
            <strong>Side view (sagittal).</strong> The brain seen from the side, with the nose pointing
            right. The left and right halves are stacked on top of each other.
          </li>
          <li>
            <strong>Back view (coronal).</strong> The brain seen from behind, so the brain’s left side is
            on your left. Front and back are stacked.
          </li>
          <li>
            <strong>Top view (axial).</strong> The brain seen from above, with the nose at the top. The
            brain’s left side is on your left.
          </li>
        </ul>
        <p>The prompt tells you which view you’re painting. Paint outside the brain outline doesn’t count.</p>
      </Section>

      <Section n="02" id="how-answer" title="The answer">
        <p>
          Scientists combined thousands of published brain-imaging studies into one map for each word. To
          make the answer, we look straight through the brain in each view and keep the{' '}
          <strong>strongest 5%</strong> of the brain’s area: about one-twentieth of each picture. Tiny
          specks smaller than 5 squares are dropped.
        </p>
      </Section>

      <Section n="03" id="how-score" title="Scoring">
        <p>Each word scores 0 to 100 on its one view. In plain words:</p>
        <ul class="ip-list">
          <li>
            <strong>Paint over a spot again to make it darker.</strong> One stroke is light, a second stroke
            over it is medium, a third is dark. Going back and forth inside one stroke still counts once.
          </li>
          <li>
            <strong>Darker means more sure.</strong> The real map has a hot core and a cooler rim. Dark paint
            on the hottest part scores the most; light paint is a cheaper guess.
          </li>
          <li>
            <strong>A little outside is forgiven.</strong> Paint up to 2 squares past the edge of the answer
            costs only a quarter as much as paint further away.
          </li>
          <li>
            <strong>Painting everywhere scores 0.</strong> Paint far from the answer counts against you, so
            more isn’t safer.
          </li>
        </ul>
        <p class="ip-formula">
          <span class="ipf-l">match</span>
          <span class="ipf-eq">=</span>
          <span class="ipf-frac">
            <span>2 × (your paint × the map’s heat, square by square)</span>
            <span>all your paint + all the map’s heat</span>
          </span>
        </p>
        <p>
          A match of 0.1 or less scores 0 and a match of 0.7 or more scores 100, with a straight line in
          between. An empty view scores 0. The seven words add up to a dive score out of 700.
        </p>
        <h3>The descent</h3>
        <p>
          Every point sinks you 0.1 mm into the head: through the scalp, the skull, the fluid around the
          brain, the cortex and the white matter, down to the deep nuclei. A perfect 700 reaches 70 mm, the
          deep core. The depth gauge shows how far you’ve come.
        </p>
        <h3>What’s a good score?</h3>
        <p class="ip-small">Typical scores on one view (every scheduled word and view is checked):</p>
        <table class="ip-table ip-scores">
          <thead>
            <tr>
              <th scope="col">If you…</th>
              <th scope="col">You’d score about</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>paint the whole brain, light or dark</td>
              <td class="num">0</td>
            </tr>
            <tr>
              <td>paint random blobs</td>
              <td>
                under <span class="num">15</span>, usually <span class="num">0</span>
              </td>
            </tr>
            <tr>
              <td>nail the shape but spill one square past every edge</td>
              <td>
                over <span class="num">80</span>
              </td>
            </tr>
            <tr>
              <td>paint exactly the answer, one stroke</td>
              <td class="num">98</td>
            </tr>
            <tr>
              <td>paint the answer darkest where it’s hottest</td>
              <td class="num">100</td>
            </tr>
          </tbody>
        </table>
      </Section>

      <Section n="04" id="how-controls" title="Controls">
        <ul class="ip-list">
          <li>
            <strong>30 seconds a word.</strong> Paint, then press <strong>Dive</strong>. When the ring runs
            out, whatever you’ve painted is submitted for you.
          </li>
          <li>
            <strong>Mouse, pen or finger:</strong> drag on the view to paint. Drag over the same spot again
            (up to three strokes) to make it darker; the eraser wipes it back to nothing.
          </li>
          <li>
            <strong>Brush sizes and eraser.</strong> The three dots pick a small, medium or large brush; the
            eraser button switches to erasing.
          </li>
          <li>
            <strong>Undo, Redo, Clear</strong> work on the word you’re painting. Clear wipes it, and Undo
            brings it back.
          </li>
          <li>
            Your dive is saved on this device as you go. If you close the tab, the clock keeps running:
            you come back to the time that’s left, and a word whose time ran out is scored as painted.
          </li>
        </ul>
        <h3 id="how-keys">Keyboard</h3>
        <table class="ip-table ip-keys" aria-labelledby="how-keys">
          <thead>
            <tr>
              <th scope="col">Key</th>
              <th scope="col">Does</th>
            </tr>
          </thead>
          <tbody>
            {KEYS.map(([k, d]) => (
              <tr key={d}>
                <td>{k}</td>
                <td>{d}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p>
          After each word you see the real map over your painting and how deep you sank. Press{' '}
          <strong>Descend</strong> for the next word. After the seventh you get your dive score, and you can
          come back tomorrow to keep your streak going.
        </p>
      </Section>

      <p class="ip-cta">
        <a class="primary as-link" href="#/">
          Play today’s dive
          <ArrowIcon />
        </a>
        <a class="text-link" href="#/about">
          About, data and privacy
        </a>
      </p>
    </article>
  )
}

export function About({ onDataCleared }: { onDataCleared: () => void }) {
  const h = usePageHeading()
  return (
    <article class="ip" aria-labelledby="about-h">
      <header class="ip-head">
        <p class="kicker">About, data and privacy</p>
        <h1 id="about-h" ref={h} tabIndex={-1}>
          About
        </h1>
        <p class="ip-lede">
          Paint the Brain is a free daily game about where things happen in the brain, or more exactly,
          where brain-imaging studies <em>report</em> activity. It was made by a high-school student as a
          learning project. It is not affiliated with or endorsed by Neurosynth, NeuroQuery, FSL or nilearn.
        </p>
      </header>

      <Section n="01" id="ab-maps" title="Where the maps come from">
        <p>Each word’s map comes from one of two open research projects. The game tells you which one.</p>
        <div class="ip-pair">
          <div class="ip-card">
            <h3>Neurosynth</h3>
            <p>
              Neurosynth gathers brain coordinates from more than 14,000 published brain-imaging studies.
              For today’s word, it splits the studies into two groups: those whose abstract (the short
              summary) uses the word, and all the others. It then tests, at every point in the brain,
              whether activity was reported more often in the first group. The map shows how strong that
              difference is (a “z-score”). Neurosynth calls this an <em>association test</em> map.
            </p>
          </div>
          <div class="ip-card">
            <h3>NeuroQuery</h3>
            <p>
              NeuroQuery is a computer model trained on 13,459 neuroscience papers. Given a word, it{' '}
              <em>predicts</em> where studies that mention that word tend to report activity. Its map is a
              prediction built partly from related words. Its authors stress that it is not a statistical
              test.
            </p>
          </div>
        </div>
      </Section>

      <Section n="02" id="ab-caveats" title="Please read this before you draw conclusions">
        <ul class="ip-list ip-caveats">
          <li>
            <strong>A map is not a job description.</strong> If an area lights up for “fear”, that doesn’t
            mean the area <em>is</em> the fear center, or that it only does fear. Most brain areas take part
            in many different tasks. Working backward from “this area was active” to “so the person felt
            fear” is called <em>reverse inference</em>, and it is risky. These maps make some of those
            guesses a bit safer than a single study does, but they can’t prove what an area does.
          </li>
          <li>
            <strong>Words are rough labels.</strong> The maps are built from the words in papers, not from
            what each study actually measured. A paper can say “pain” about hurt feelings, or “self” in
            “self-report questionnaire”.
          </li>
          <li>
            <strong>Published studies aren’t the whole truth.</strong> The maps reflect what researchers
            chose to study and report.
          </li>
          <li class="ip-medical">
            <strong>This is a game, not medical advice.</strong> Nothing here can tell you anything about
            your own brain or health. If you’re worried about your health, talk to a doctor or a trusted
            adult.
          </li>
        </ul>
      </Section>

      <Section n="03" id="ab-credits" title="Credits and licenses">
        <dl class="ip-credits">
          <div>
            <dt>Neurosynth</dt>
            <dd>
              <p class="ip-notice">
                Contains information from <Ext href={NEUROSYNTH_DATA}>Neurosynth</Ext>, which is made
                available here under the <Ext href={ODBL}>Open Database License (ODbL)</Ext>.
              </p>
              <p class="ip-cite">
                Yarkoni T, Poldrack RA, Nichols TE, Van Essen DC, Wager TD (2011). Large-scale automated
                synthesis of human functional neuroimaging data. <em>Nature Methods</em> 8(8):665–670.
                doi:10.1038/nmeth.1635
              </p>
            </dd>
          </div>
          <div>
            <dt>NeuroQuery</dt>
            <dd>
              <p>
                Some words use the NeuroQuery model, Copyright (c) 2020, Jérôme Dockès, released under the
                BSD 3-Clause License (full notice below).
              </p>
              <p class="ip-cite">
                Dockès J, Poldrack RA, Primet R, Gözükan H, Yarkoni T, Suchanek F, Thirion B, Varoquaux G
                (2020). NeuroQuery, comprehensive meta-analysis of human brain mapping. <em>eLife</em>{' '}
                9:e53385. doi:10.7554/eLife.53385
              </p>
            </dd>
          </div>
          <div>
            <dt>Brain region names</dt>
            <dd>
              From the Harvard-Oxford cortical and subcortical structural atlases (Harvard Center for
              Morphometric Analysis; distributed with FSL, University of Oxford), licensed under{' '}
              <Ext href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</Ext>. We split the
              cortical labels into left and right and flattened them to match each view. The atlas doesn’t
              cover the cerebellum or some boundary areas, so those show as unlabeled.
            </dd>
          </div>
          <div>
            <dt>Brain outlines</dt>
            <dd>
              The glass-brain drawings are adapted from <Ext href="https://nilearn.github.io">nilearn</Ext>,
              Copyright (c) The nilearn developers, BSD 3-Clause License (full notice below).
            </dd>
          </div>
          <div>
            <dt>Built with</dt>
            <dd>
              NiMARE (Salo et al. 2023, <em>Aperture Neuro</em> 3:1–32, doi:10.52294/001c.87681), nilearn,
              NumPy, SciPy and nibabel, and with Preact and Vite for the site.
            </dd>
          </div>
          <div>
            <dt>Landing brain</dt>
            <dd>
              The turning brain on the first screen is a sample of surface points from the 2 mm brain mask
              of FSL’s MNI ICBM 152 non-linear 6th generation template (MNI152NLin6Asym; Janke AL), as
              distributed with NiMARE via TemplateFlow. FMRIB Software Library, © 2018 The University of
              Oxford, used under the{' '}
              <Ext href="https://raw.githubusercontent.com/templateflow/tpl-MNI152NLin6Asym/master/LICENSE">FSL licence</Ext>{' '}
              (non-commercial use).
            </dd>
          </div>
          <div>
            <dt>Fonts</dt>
            <dd>
              Caveat Brush (© 2015 Google Inc.) and Figtree (© 2022 The Figtree Project Authors), both under
              the SIL Open Font License 1.1.
            </dd>
          </div>
        </dl>

        <div class="ip-open">
          <h3>The game data is open</h3>
          <p>
            Our term files are a database made from Neurosynth, so they are shared under the same license,
            the <Ext href={ODBL}>ODbL 1.0</Ext>. Download them here:{' '}
            <a href={DIVES_URL} translate={false}>
              dives.json
            </a>{' '}
            lists every day’s seven prompts, and each word’s file is at{' '}
            <code translate={false}>terms/&lt;id&gt;.json</code>.
            These JSON files are the machine-readable copy of the whole derived database. The game’s code is
            MIT-licensed.
          </p>
        </div>

        <details class="ip-details">
          <summary>Full license notices</summary>
          <h3>NeuroQuery (BSD 3-Clause)</h3>
          <pre>{NEUROQUERY_NOTICE}</pre>
          <h3>nilearn (BSD 3-Clause)</h3>
          <pre>{NILEARN_NOTICE}</pre>
        </details>
      </Section>

      <Section n="04" id="ab-privacy" title="Privacy">
        <p class="ip-short">
          <strong>Short version:</strong> no accounts, no cookies, no ads, no analytics, no tracking. Your
          results never leave your device unless you share them yourself.
        </p>
        <h3>What the site downloads</h3>
        <p>
          Only its own files, from the same website: the page, its code, styles and fonts, the dive schedule (
          <code translate={false}>dives.json</code>) and today’s seven word files (
          <code translate={false}>terms/&lt;id&gt;.json</code>). It doesn’t contact any other server. The
          fonts are stored with the site, not loaded from a font service.
        </p>
        <h3 id="ab-stored">What is saved on your device</h3>
        <p>
          The game uses your browser’s local storage (not cookies). Every key starts with{' '}
          <code translate={false}>{PREFIX}</code>:
        </p>
        <div class="ip-table-wrap">
          <table class="ip-table ip-storage" aria-labelledby="ab-stored">
            <thead>
              <tr>
                <th scope="col">Key</th>
                <th scope="col">What it holds</th>
                <th scope="col">When it’s removed</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td data-label="Key">
                  <code translate={false}>{PREFIX}dive:YYYY-MM-DD</code>
                </td>
                <td data-label="What it holds">
                  Today’s dive: each finished word with its view, score and painting (a compact grid), and the
                  word in progress with its painting and the time its 30 seconds run out
                </td>
                <td data-label="When it’s removed">When you start the next day’s dive</td>
              </tr>
              <tr>
                <td data-label="Key">
                  <code translate={false}>{PREFIX}history</code>
                </td>
                <td data-label="What it holds">
                  For each dive you finished: the dive number, your score for each of the seven words, your
                  total, and the time you finished
                </td>
                <td data-label="When it’s removed">Only when you clear it</td>
              </tr>
              <tr>
                <td data-label="Key">
                  <code translate={false}>{PREFIX}landing</code>
                </td>
                <td data-label="What it holds">The date you last saw the start screen, so it shows once a day</td>
                <td data-label="When it’s removed">Only when you clear it</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p>
          Your streak and stats are worked out from <code translate={false}>{PREFIX}history</code>; they
          aren’t stored separately. If your browser blocks storage (some private modes), the game still
          works, but forgets everything when you close the tab.
        </p>
        <h3>Sharing</h3>
        <p>
          The Share button only builds a short text: dive number, total score, depth, streak and one colored
          square per word for its score band. It never includes the words or where you painted. Depending on your device, the text is
          copied to your clipboard or put in your device’s share menu, and it goes nowhere unless you paste
          or send it.
        </p>
        <h3 id="ab-delete">Deleting your data</h3>
        <p>
          Use the button below to delete everything this game saved on this device. You can also clear the
          site data (sometimes called “cookies and site data”) for this site in your browser’s settings.
          Either way removes every <code translate={false}>{PREFIX}</code> key, including your history and
          streak.
        </p>
        <ClearData onCleared={onDataCleared} />
      </Section>

      <Section n="05" id="ab-who" title="Who made this">
        <p>
          Paint the Brain was made by Ishaan Cherukuri, a high-school student, for fun and for learning. It’s
          not a scientific or medical tool. If you spot a mistake in a definition or explanation, please say
          so. Getting the science right matters more than the game.
        </p>
      </Section>

      <p class="ip-cta">
        <a class="primary as-link" href="#/">
          Play today’s dive
          <ArrowIcon />
        </a>
        <a class="text-link" href="#/how">
          How to play
        </a>
      </p>
    </article>
  )
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/** Two-step, in-page confirmation (no window.confirm). Deletes only ptb:v2:* keys. */
function ClearData({ onCleared }: { onCleared: () => void }) {
  const [step, setStep] = useState<'idle' | 'confirm' | 'done'>('idle')
  const [summary, setSummary] = useState(() => save.summary())
  const triggerRef = useRef<HTMLButtonElement>(null)
  const cancelRef = useRef<HTMLButtonElement>(null)
  const statusRef = useRef<HTMLParagraphElement>(null)
  const empty = summary.games === 0 && summary.unfinished === 0

  useLayoutEffect(() => {
    if (step === 'confirm') cancelRef.current?.focus()
    if (step === 'done') statusRef.current?.focus()
  }, [step])

  const cancel = () => {
    setStep('idle')
    requestAnimationFrame(() => triggerRef.current?.focus())
  }
  const confirm = () => {
    save.deleteAll()
    setSummary(save.summary())
    setStep('done')
    onCleared()
  }

  return (
    <div class="ip-clear" data-step={step}>
      <p class="ip-clear-now">
        <span class="kicker">On this device now</span>
        {empty ? (
          <span>Nothing saved.</span>
        ) : (
          <span>
            {plural(summary.games, 'saved result', 'saved results')} ·{' '}
            {plural(summary.unfinished, 'unfinished dive', 'unfinished dives')}
          </span>
        )}
      </p>
      {step === 'confirm' ? (
        <div
          class="ip-confirm"
          role="group"
          aria-labelledby="clear-q"
          onKeyDown={(e) => {
            if (e.key === 'Escape') cancel()
          }}
        >
          <p id="clear-q">
            <strong>Are you sure?</strong> This deletes your streak and history on this device. It can’t be
            undone.
          </p>
          <div class="ip-confirm-actions">
            <button type="button" class="danger" onClick={confirm}>
              Delete my data
            </button>
            <button type="button" class="ghost-btn" ref={cancelRef} onClick={cancel}>
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          class="ghost-btn danger-outline"
          ref={triggerRef}
          disabled={empty}
          onClick={() => setStep('confirm')}
        >
          Clear my data…
        </button>
      )}
      <p class="ip-clear-status" role="status" aria-live="polite" ref={statusRef} tabIndex={-1}>
        {step === 'done' ? 'Done. Everything this game saved on this device has been deleted.' : ''}
      </p>
    </div>
  )
}
