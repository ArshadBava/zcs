import { useEffect, useState } from "react";
import Papers, { CourseTabs } from "./Papers.jsx";
import Teacher from "./Teacher.jsx";
function useHash() {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const onChange = () => { setHash(location.hash); scrollTo(0, 0); };
    addEventListener("hashchange", onChange);
    return () => removeEventListener("hashchange", onChange);
  }, []);
  return hash;
}

async function api(path, options) {
  const res = await fetch("/api/" + path, options);
  if (!res.ok) throw new Error(res.status);
  return res.json();
}

function Load({ path, children }) {
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => { api(path).then(setData, () => setFailed(true)); }, [path]);
  if (failed) return <p role="alert">Could not load this page. Check your connection and refresh.</p>;
  return data ? children(data) : <p>Loading…</p>;
}

const SUBJECTS = ["Computer Science", "Computer Application"];
const FEATURES = [["Digital study materials", "Everything for a chapter in one place."],
  ["PowerPoint presentations", "Download class slides."], ["Chapter-wise study notes", "Read or save PDF notes."],
  ["Previous year questions", "Prepare with real exam papers."], ["Online MCQ practice", "Check each answer as you go."],
  ["Interactive quizzes", "Get your score at once."]];

const Icon = ({ subject }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" className="icon">
    <path d={subject.includes("Application") ? "M3 4h18v16H3zM3 9h18M8 9v11" : "M8 7l-5 5 5 5M16 7l5 5-5 5M14 4l-4 16"} />
  </svg>
);

function Cards({ filter = () => true }) {
  return (
    <Load path="courses/">
      {(courses) => (
        <div className="grid">
          {courses.filter(filter).map((c) => (
            <a className="card" key={c.id} href={`#/course/${c.id}`}>
              <Icon subject={c.subject} />
              <h3>{c.level} {c.subject}</h3>
              <span className="btn">Explore</span>
            </a>
          ))}
          {!courses.filter(filter).length && <p>No classes added yet.</p>}
        </div>
      )}
    </Load>
  );
}

function Home() {
  return (
    <>
      <section className="hero">
  <div className="hero-text">
    <span className="eyebrow">Zaitoon International Campus</span>
    <h1>Welcome to <span>Z CS</span></h1>
    <p className="sub">Your digital learning space for Computer Science and Computer Application.</p>
    <p className="lead">Access study notes, presentations, previous year questions and chapter-wise quizzes anytime, anywhere.</p>
    <div className="hero-actions">
      <a className="btn light" href="#/subjects">Choose your subject</a>
      
    </div>
  </div>
  <ol className="steps">
    <li><b>Learn</b><span>Notes and slides for every chapter</span></li>
    <li><b>Practise</b><span>MCQs with instant answers</span></li>
    <li><b>Excel</b><span>Quizzes and previous year papers</span></li>
  </ol>
</section>
      <h2>Your classes</h2>
      <Cards />
      <h2>What you can do here</h2>
      <div className="grid">
        {FEATURES.map(([t, d]) => <div className="feature" key={t}><h3>{t}</h3><p>{d}</p></div>)}
      </div>
    </>
  );
}

function Subjects() {
  return (
    <>
      <h2>Choose a subject</h2>
      <div className="grid">
        {SUBJECTS.map((s) => (
          <a className="card" key={s} href={`#/subject/${encodeURIComponent(s)}`}><Icon subject={s} /><h3>{s}</h3></a>
        ))}
      </div>
    </>
  );
}

function Subject({ id }) {
  const name = decodeURIComponent(id);
  return <><h2>{name}: choose your class</h2><Cards filter={(c) => c.subject === name} /></>;
}

function Course({ id }) {
  return (
    <Load path={`courses/${id}/chapters/`}>
      {(chapters) => (
        <section>
          <CourseTabs id={id} active="chapters" />
          <h2>Chapters</h2>
          {chapters.map((c) => (
            <a className="row" key={c.id} href={`#/chapter/${c.id}`}><b>{c.number}</b>{c.title}</a>
          ))}
          {!chapters.length && <p>No chapters yet.</p>}
        </section>
      )}
    </Load>
  );
}

const GROUPS = { notes: "Study notes", ppt: "Presentations", pyq: "Previous year papers", other: "Other" };

function Chapter({ id }) {
  return (
    <Load path={`chapters/${id}/`}>
      {(ch) => (
        <>
          <h2>{ch.number}. {ch.title}</h2>
          {Object.entries(GROUPS).map(([kind, label]) => {
            const items = ch.materials.filter((m) => m.kind === kind);
            return items.length > 0 && (
              <section key={kind}>
                <h3>{label}</h3>
                {items.map((m) => {
                  const url = new URL(m.url).pathname;
                  return (
                    <div className="row" key={m.id}>
                      <span>{m.title}</span>
                      {url.endsWith(".pdf") && <a className="btn" href={url} target="_blank" rel="noreferrer">View</a>}
                      <a className="btn" href={url} download>Download</a>
                    </div>
                  );
                })}
              </section>
            );
          })}
          <section>
            <h3>Practice and quizzes</h3>
            {[...new Set(ch.quizzes.map((q) => q.topic))].sort().map((topic) => (
              <div key={topic}>
                <h4>{topic || "Whole chapter"}</h4>
                {ch.quizzes.filter((q) => q.topic === topic).map((q) => (
                  <div className="row" key={q.id}>
                    <span>{q.title}</span>
                    {q.allow_retake && <a className="btn alt" href={`#/practice/${q.id}`}>Practise</a>}
                    <a className="btn" href={`#/quiz/${q.id}`}>Start quiz</a>
                  </div>
                ))}
              </div>
            ))}
            {!ch.quizzes.length && <p>No quizzes yet.</p>}
          </section>
        </>
      )}
    </Load>
  );
}

const wasDone = (key) => { try { return !!localStorage.getItem(key); } catch { return false; } };
const markDone = (key) => { try { localStorage.setItem(key, "1"); } catch { /* storage blocked */ } };

const shuffle = (list) => {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
const mix = (questions) => shuffle(questions).map((q) => ({ ...q, choices: shuffle(q.choices) }));
const post = (path, body) =>
  api(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

function Practice({ quiz }) {
  const [questions] = useState(() => mix(quiz.questions));
  const [checked, setChecked] = useState({});
  const [error, setError] = useState("");
  async function pick(question, choice) {
    setError("");
    try {
      const r = await post(`quizzes/${quiz.id}/check/`, { question });
      setChecked((old) => ({ ...old, [question]: { ...r, chosen: choice } }));
    } catch {
      setError("Could not check the answer. Tap it again.");
    }
  }
  return (
    <>
      {error && <p role="alert">{error}</p>}
      {questions.map((q, i) => {
        const r = checked[q.id];
        return (
          <fieldset key={q.id} disabled={!!r}>
            <legend>{i + 1}. {q.text}</legend>
            {q.choices.map((c) => {
              const mark = r ? (c.id === r.correct ? "right" : c.id === r.chosen ? "wrong" : "") : "";
              return (
                <button type="button" className={`choice ${mark}`} key={c.id} onClick={() => pick(q.id, c.id)}>
                  <span>{c.text}</span>
                  {mark === "right" && <em>Correct answer</em>}
                  {mark === "wrong" && <em>Your answer</em>}
                </button>
              );
            })}
            {r?.explanation && <p>{r.explanation}</p>}
          </fieldset>
        );
      })}
    </>
  );
}

function Attempt({ quiz }) {
  const [questions, setQuestions] = useState(() => mix(quiz.questions));
  const key = `done-quiz-${quiz.id}`;
  const [locked] = useState(() => !quiz.allow_retake && wasDone(key));
  const [answers, setAnswers] = useState({});
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  if (locked) return <p>You already attempted this quiz. Your teacher allows one attempt.</p>;

  async function submit() {
    setBusy(true);
    setError("");
    try {
      const data = await api(`quizzes/${quiz.id}/submit/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answers }),
      });
      setResult(data);
      if (!quiz.allow_retake) markDone(key);
      scrollTo(0, 0);
    } catch {
      setError("Could not submit. Your answers are still here. Try again.");
    }
    setBusy(false);
  }

  const done = Object.keys(answers).length;
  return (
    <>
      {result && <p className="score" role="status">You scored {result.score} out of {result.total}</p>}
      {questions.map((q, i) => {
        const r = result?.results.find((x) => x.question === q.id);
        return (
          <fieldset key={q.id} disabled={!!result || busy}>
            <legend>{i + 1}. {q.text}</legend>
            {q.choices.map((c) => {
              const mark = r && (c.id === r.correct ? "right" : c.id === r.chosen ? "wrong" : "");
              return (
                <label className={`choice ${mark || ""}`} key={c.id}>
                  <input type="radio" name={`q${q.id}`} checked={answers[q.id] === c.id}
                    onChange={() => setAnswers({ ...answers, [q.id]: c.id })} />
                  <span>{c.text}</span>
                  {mark === "right" && <em>Correct answer</em>}
                  {mark === "wrong" && <em>Your answer</em>}
                </label>
              );
            })}
            {r?.explanation && <p>{r.explanation}</p>}
          </fieldset>
        );
      })}
      {error && <p role="alert">{error}</p>}
      {!result && (
        <button className="btn" onClick={submit} disabled={busy}>
          Submit answers ({done}/{quiz.questions.length})
        </button>
      )}
      {result && quiz.allow_retake && (
        <button className="btn" onClick={() => { setResult(null); setAnswers({}); setQuestions(mix(quiz.questions)); }}>Try again</button>
      )}
    </>
  );
}

export default function App() {
  const hash = useHash();
  const [, page, id] = hash.split("/");
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const wait = new Promise((done) => setTimeout(done, 1200));
    Promise.allSettled([api("courses/"), wait]).then(() => setReady(true));
  }, []);
  if (page === "teacher") return <Teacher />;
  if (!ready) {
    return (
      <div className="splash" role="status">
        <img src="/logo.png" alt="Z CS" /><div className="spinner" /><span>Loading…</span>
      </div>
    );
  }
  const Page = { subjects: Subjects, subject: Subject, course: Course, chapter: Chapter , papers: Papers}[page];
  const isQuiz = page === "quiz" || page === "practice";
  return (
    <>
      <header className="navbar">
  <a href="#/" className="brand"><img src="/logo.png" alt="Z CS home" /></a>
  <nav>
    <a href="#/" className={!page ? "active" : ""}>Home</a>
    <a href="#/subjects" className={page ? "active" : ""}>Subjects</a>
    {page && <button onClick={() => history.back()}>Back</button>}
  </nav>
  <img className="partner" src="/zaitoon.png" alt="Zaitoon campus" />
</header>
      <main key={hash}>
        {isQuiz ? (
          <Load path={`quizzes/${id}/`}>
            {(quiz) => (
              <>
                <h2>{quiz.title}</h2>
                {page === "quiz" ? <Attempt quiz={quiz} />
                  : quiz.allow_retake ? <Practice quiz={quiz} /> : <p>Practice is off for this quiz.</p>}
              </>
            )}
          </Load>
        ) : Page ? <Page id={id} /> : <Home />}
      </main>
      <footer className="site-footer">
  <div className="footer-grid">
    <div className="footer-brand">
      <img src="/logo-full.png" alt="Z CS. Learn. Practise. Excel." />
      <p>Zaitoon International Campus</p>
      <p className="muted">Computer Science &amp; Computer Application</p>
    </div>
    <div>
      <h4>Explore</h4>
      <a href="#/">Home</a>
      <a href="#/subjects">Subjects</a>
      <a href="#/subject/Computer%20Science">Computer Science</a>
      <a href="#/subject/Computer%20Application">Computer Application</a>
    </div>
    <div>
      <h4>What you get</h4>
      <span>Study notes</span>
      <span>Presentations</span>
      <span>Previous year questions</span>
      <span>MCQ practice and quizzes</span>
    </div>
  </div>
  <div className="footer-bottom">
    <span>© {new Date().getFullYear()} Arshad Bava. All rights reserved.</span>
    <span className="tagline">Learn · Practise · Excel</span>
  </div>
</footer>
    </>
  );
}
