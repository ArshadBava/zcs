import { useEffect, useState } from "react";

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

function Home() {
  return (
    <Load path="courses/">
      {(courses) => ["Plus One", "Plus Two"].map((level) => (
        <section key={level}>
          <h2>{level}</h2>
          {courses.filter((c) => c.level === level).map((c) => (
            <a className="row" key={c.id} href={`#/course/${c.id}`}>{c.subject}</a>
          ))}
          {!courses.some((c) => c.level === level) && <p>No subjects yet.</p>}
        </section>
      ))}
    </Load>
  );
}

function Course({ id }) {
  return (
    <Load path={`courses/${id}/chapters/`}>
      {(chapters) => (
        <section>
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
            <h3>Quizzes</h3>
            {ch.quizzes.map((q) => <a className="row" key={q.id} href={`#/quiz/${q.id}`}>{q.title}</a>)}
            {!ch.quizzes.length && <p>No quizzes yet.</p>}
          </section>
        </>
      )}
    </Load>
  );
}

const wasDone = (key) => { try { return !!localStorage.getItem(key); } catch { return false; } };
const markDone = (key) => { try { localStorage.setItem(key, "1"); } catch { /* storage blocked */ } };

function Attempt({ quiz }) {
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
      {quiz.questions.map((q, i) => {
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
        <button className="btn" onClick={() => { setResult(null); setAnswers({}); }}>Try again</button>
      )}
    </>
  );
}

export default function App() {
  const hash = useHash();
  const [, page, id] = hash.split("/");
  const Page = { course: Course, chapter: Chapter }[page];
  return (
    <>
      <header>
        <a href="#/">StudyHub</a>
        {page && <button onClick={() => history.back()}>Back</button>}
      </header>
      <main key={hash}>
        {page === "quiz" ? (
          <Load path={`quizzes/${id}/`}>
            {(quiz) => <><h2>{quiz.title}</h2><Attempt quiz={quiz} /></>}
          </Load>
        ) : Page ? <Page id={id} /> : <Home />}
      </main>
    </>
  );
}
