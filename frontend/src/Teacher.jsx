import { useEffect, useState } from "react";
import "./teacher.css";

const csrf = () => (document.cookie.match(/(?:^|; )csrftoken=([^;]+)/) || [])[1] || "";

async function call(path, { method = "GET", json, form } = {}) {
  const headers = { "X-CSRFToken": csrf() };
  if (json) headers["Content-Type"] = "application/json";
  const res = await fetch("/api/teacher/" + path, {
    method, headers, credentials: "same-origin", body: json ? JSON.stringify(json) : form,
  });
  if (res.status === 204) return null;
  const data = await res.json().catch(() => null);
  if (!res.ok) throw { status: res.status, data };
  return data;
}

function errText(e) {
  if (e.status === 401 || e.status === 403) return "Please log in again.";
  const d = e.data;
  if (!d) return "Something went wrong. Check your connection and try again.";
  if (typeof d === "string") return d;
  if (d.detail) return d.detail;
  return Object.values(d).flat().map((x) => (typeof x === "string" ? x : JSON.stringify(x))).join(" ");
}

function useData(path) {
  const [data, setData] = useState(null);
  const [n, setN] = useState(0);
  const [err, setErr] = useState("");
  useEffect(() => { call(path).then(setData, (e) => setErr(errText(e))); }, [path, n]);
  return [data, () => setN((x) => x + 1), err];
}

function useAct(reload) {
  const [msg, setMsg] = useState("");
  const act = async (fn, ok = "") => {
    setMsg("");
    try { await fn(); setMsg(ok); reload(); return true; } catch (e) { setMsg(errText(e)); return false; }
  };
  return [msg, act];
}

const Note = ({ msg }) => msg && <p className="note" role="status">{msg}</p>;

function Login({ onDone }) {
  const [f, setF] = useState({ username: "", password: "" });
  const [msg, setMsg] = useState("");
  async function submit(e) {
    e.preventDefault();
    try { onDone((await call("login/", { method: "POST", json: f })).username); } catch (x) { setMsg(errText(x)); }
  }
  return (
    <form className="panel narrow" onSubmit={submit}>
      <h2>Teacher login</h2>
      <label>Username<input value={f.username} autoComplete="username" onChange={(e) => setF({ ...f, username: e.target.value })} /></label>
      <label>Password<input type="password" value={f.password} autoComplete="current-password" onChange={(e) => setF({ ...f, password: e.target.value })} /></label>
      <Note msg={msg} />
      <button className="btn">Log in</button>
    </form>
  );
}

function Courses({ go }) {
  const [list, , err] = useData("courses/");
  return (
    <div className="panel">
      <h2>Choose a class</h2>
      {err && <p className="note">{err}</p>}
      {list?.map((c) => <button key={c.id} className="row big" onClick={() => go({ name: "chapters", course: c })}>{c.label}</button>)}
      {list && !list.length && <p>No classes yet. Ask the admin to add them.</p>}
    </div>
  );
}

function Chapters({ course, go }) {
  const [list, reload] = useData(`chapters/?course=${course.id}`);
  const [msg, act] = useAct(reload);
  const [num, setNum] = useState("");
  const [title, setTitle] = useState("");
  const next = list ? Math.max(0, ...list.map((c) => c.number)) + 1 : 1;
  return (
    <div className="panel">
      <h2>Chapters</h2>
      <button className="btn alt" onClick={() => go({ name: "papers", course })}>Question papers</button>
      <Note msg={msg} />
      {list?.map((c) => (
        <div className="row" key={c.id}>
          <b>{c.number}</b><span>{c.title}</span>
          <button className="btn" onClick={() => go({ name: "chapter", course, chapter: c })}>Open</button>
          <button className="btn alt" onClick={() => {
            const t = prompt("New chapter name", c.title);
            if (t?.trim()) act(() => call(`chapters/${c.id}/`, { method: "PATCH", json: { title: t.trim() } }), "Chapter renamed.");
          }}>Rename</button>
          <button className="btn danger" onClick={() => confirm(`Delete "${c.title}" with all its files and quizzes?`) &&
            act(() => call(`chapters/${c.id}/`, { method: "DELETE" }), "Chapter deleted.")}>Delete</button>
        </div>
      ))}
      <h3>Add a chapter</h3>
      <div className="tform">
        <input type="number" min="1" placeholder={`No. ${next}`} value={num} onChange={(e) => setNum(e.target.value)} />
        <input placeholder="Chapter name" value={title} onChange={(e) => setTitle(e.target.value)} />
        <button className="btn" disabled={!title.trim()} onClick={async () => {
          if (await act(() => call("chapters/", { method: "POST", json: { course: course.id, number: Number(num) || next, title: title.trim() } }), "Chapter added.")) { setTitle(""); setNum(""); }
        }}>Add</button>
      </div>
    </div>
  );
}

const KINDS = [["notes", "Study notes"], ["ppt", "Presentation (as PDF)"], ["pyq", "Previous year paper"], ["other", "Other"]];

function Chapter({ course, chapter, go }) {
  const [mats, reloadM] = useData(`materials/?chapter=${chapter.id}`);
  const [quizzes, reloadQ] = useData(`quizzes/?chapter=${chapter.id}`);
  const [mMsg, actM] = useAct(reloadM);
  const [qMsg, actQ] = useAct(reloadQ);
  const [m, setM] = useState({ kind: "notes", title: "", file: null });
  const [q, setQ] = useState({ title: "", topic: "", allow_retake: true });
  const [busy, setBusy] = useState(false);

  async function upload() {
    const form = new FormData();
    form.append("chapter", chapter.id); form.append("kind", m.kind); form.append("title", m.title.trim()); form.append("file", m.file);
    setBusy(true);
    if (await actM(() => call("materials/", { method: "POST", form }), "Uploaded.")) setM({ ...m, title: "", file: null });
    setBusy(false);
  }
  return (
    <>
      <div className="panel">
        <h2>Study materials</h2>
        <Note msg={mMsg} />
        {mats?.map((x) => (
          <div className="row" key={x.id}>
            <span>{x.title} <em className="badge">{KINDS.find((k) => k[0] === x.kind)?.[1]}</em></span>
            <a className="btn alt" href={new URL(x.file, location.href).pathname} target="_blank" rel="noreferrer">View</a>
            <button className="btn danger" onClick={() => confirm(`Delete "${x.title}"?`) && actM(() => call(`materials/${x.id}/`, { method: "DELETE" }), "Deleted.")}>Delete</button>
          </div>
        ))}
        {mats && !mats.length && <p>Nothing uploaded yet.</p>}
        <h3>Upload a PDF</h3>
        <div className="tform">
          <select value={m.kind} onChange={(e) => setM({ ...m, kind: e.target.value })}>{KINDS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
          <input placeholder="Title, e.g. Chapter 1 notes" value={m.title} onChange={(e) => setM({ ...m, title: e.target.value })} />
          <input type="file" accept="application/pdf,.pdf" key={m.file ? "f" : "n"} onChange={(e) => setM({ ...m, file: e.target.files[0] })} />
          <button className="btn" disabled={busy || !m.file || !m.title.trim()} onClick={upload}>{busy ? "Uploading…" : "Upload"}</button>
        </div>
        <p className="hint">PDF only. Save PowerPoint slides as PDF first. Student tablets cannot open PPT files. Maximum 25 MB.</p>
      </div>
      <div className="panel">
        <h2>Quizzes</h2>
        <Note msg={qMsg} />
        {quizzes?.map((z) => (
          <div className="row" key={z.id}>
            <span>{z.title}{z.topic && <em className="badge">{z.topic}</em>} <small>{z.question_count} questions</small></span>
            <button className={`btn ${z.is_published ? "" : "alt"}`} onClick={() => actQ(() => call(`quizzes/${z.id}/`, { method: "PATCH", json: { is_published: !z.is_published } }))}>
              {z.is_published ? "Published" : "Hidden: tap to publish"}
            </button>
            <button className="btn alt" onClick={() => actQ(() => call(`quizzes/${z.id}/`, { method: "PATCH", json: { allow_retake: !z.allow_retake } }))}>
              {z.allow_retake ? "Retakes on" : "One attempt"}
            </button>
            <button className="btn" onClick={() => go({ name: "quiz", course, chapter, quiz: z })}>Questions</button>
            <button className="btn danger" onClick={() => confirm(`Delete quiz "${z.title}" and its questions?`) && actQ(() => call(`quizzes/${z.id}/`, { method: "DELETE" }), "Quiz deleted.")}>Delete</button>
          </div>
        ))}
        <h3>Add a quiz</h3>
        <div className="tform">
          <input placeholder="Quiz title" value={q.title} onChange={(e) => setQ({ ...q, title: e.target.value })} />
          <input placeholder="Topic (leave empty for whole chapter)" value={q.topic} onChange={(e) => setQ({ ...q, topic: e.target.value })} />
          <label className="check"><input type="checkbox" checked={q.allow_retake} onChange={(e) => setQ({ ...q, allow_retake: e.target.checked })} /> Allow retakes</label>
          <button className="btn" disabled={!q.title.trim()} onClick={async () => {
            if (await actQ(() => call("quizzes/", { method: "POST", json: { chapter: chapter.id, title: q.title.trim(), topic: q.topic.trim(), allow_retake: q.allow_retake } }), "Quiz added. Add questions, then publish it.")) setQ({ title: "", topic: "", allow_retake: true });
          }}>Add quiz</button>
        </div>
      </div>
    </>
  );
}

function QuestionForm({ quiz, question, onDone }) {
  const start = question?.choices.length ? question.choices : [];
  const rows = [...start, ...Array(Math.max(0, 4 - start.length)).fill(null)].map((c) => ({ text: c?.text || "", ok: !!c?.is_correct }));
  const [text, setText] = useState(question?.text || "");
  const [why, setWhy] = useState(question?.explanation || "");
  const [ch, setCh] = useState(rows);
  const [msg, setMsg] = useState("");
  const correct = ch.findIndex((c) => c.ok);

  async function save() {
    const json = { quiz: quiz.id, text: text.trim(), explanation: why.trim(),
      choices: ch.map((c) => ({ text: c.text.trim(), is_correct: c.ok })).filter((c) => c.text) };
    try {
      await call(question ? `questions/${question.id}/` : "questions/", { method: question ? "PUT" : "POST", json });
      onDone();
    } catch (e) { setMsg(errText(e)); }
  }
  return (
    <div className="panel inner">
      <h3>{question ? "Edit question" : "New question"}</h3>
      <label>Question<textarea rows="3" value={text} onChange={(e) => setText(e.target.value)} /></label>
      <p className="hint">Type the answers. Tap the circle beside the correct one.</p>
      {ch.map((c, i) => (
        <div className="choice-row" key={i}>
          <input type="radio" name="correct" aria-label={`Option ${i + 1} is correct`} checked={correct === i} onChange={() => setCh(ch.map((x, j) => ({ ...x, ok: i === j })))} />
          <input placeholder={`Option ${i + 1}`} value={c.text} onChange={(e) => setCh(ch.map((x, j) => (i === j ? { ...x, text: e.target.value } : x)))} />
        </div>
      ))}
      <label>Explanation (optional)<textarea rows="2" value={why} onChange={(e) => setWhy(e.target.value)} /></label>
      <Note msg={msg} />
      <div className="tform"><button className="btn" disabled={!text.trim()} onClick={save}>Save question</button><button className="btn alt" onClick={onDone}>Cancel</button></div>
    </div>
  );
}

const SAMPLE = "question,a,b,c,d,correct,explanation\nWhich is an input device?,Monitor,Keyboard,Printer,Speaker,B,A keyboard sends data into the computer.\n";

function Quiz({ quiz }) {
  const [list, reload] = useData(`questions/?quiz=${quiz.id}`);
  const [msg, act] = useAct(reload);
  const [editing, setEditing] = useState(null);
  const sample = URL.createObjectURL(new Blob(["\ufeff" + SAMPLE], { type: "text/csv" }));
  const done = () => { setEditing(null); reload(); };
  return (
    <div className="panel">
      <h2>{quiz.title}</h2>
      <Note msg={msg} />
      {editing ? <QuestionForm quiz={quiz} question={editing === "new" ? null : editing} onDone={done} /> : (
        <>
          <button className="btn" onClick={() => setEditing("new")}>Add a question</button>
          {list?.map((x, i) => (
            <div className="row" key={x.id}>
              <span>{i + 1}. {x.text}</span>
              <button className="btn alt" onClick={() => setEditing(x)}>Edit</button>
              <button className="btn danger" onClick={() => confirm("Delete this question?") && act(() => call(`questions/${x.id}/`, { method: "DELETE" }), "Question deleted.")}>Delete</button>
            </div>
          ))}
          {list && !list.length && <p>No questions yet.</p>}
          <h3>Add many questions from a file</h3>
          <div className="tform">
            <input type="file" accept=".csv" id="csv" />
            <button className="btn" onClick={() => {
              const form = new FormData(); form.append("file", document.getElementById("csv").files[0] || "");
              act(async () => { const r = await call(`quizzes/${quiz.id}/import/`, { method: "POST", form }); setMsg(`Added ${r.imported} questions.`); });
            }}>Import</button>
          </div>
          <p className="hint">Save from Excel as <b>CSV UTF-8</b>. <a href={sample} download="questions-sample.csv">Download sample file</a></p>
        </>
      )}
    </div>
  );
}

function Papers({ course }) {
  const [list, reload] = useData(`papers/?course=${course.id}`);
  const [types, reloadT] = useData("exam-types/");
  const [msg, act] = useAct(reload);
  const [tMsg, actT] = useAct(reloadT);
  const [f, setF] = useState({ exam_type: "", year: "", title: "", paper: null, answer: null });
  const [t, setT] = useState({ name: "", group: "Zaitoon" });
  const [busy, setBusy] = useState(false);
  const label = (id) => types?.find((x) => x.id === id)?.label || "";
  const patch = (p, json, ok) => act(() => call(`papers/${p.id}/`, { method: "PATCH", json }), ok);

  async function upload() {
    const form = new FormData();
    form.append("course", course.id); form.append("exam_type", f.exam_type); form.append("year", f.year.trim());
    if (f.title.trim()) form.append("title", f.title.trim());
    form.append("paper_file", f.paper);
    if (f.answer) form.append("answer_file", f.answer);
    setBusy(true);
    if (await act(() => call("papers/", { method: "POST", form }), "Uploaded. It is hidden until you tap Publish.")) setF({ ...f, title: "", paper: null, answer: null });
    setBusy(false);
  }
  return (
    <>
      <div className="panel">
        <h2>Question papers</h2>
        <Note msg={msg} />
        {list?.map((p) => (
          <div className="row" key={p.id}>
            <span>{p.title} <em className="badge">{label(p.exam_type)}</em> <small>{p.year}</small></span>
            <button className={`btn ${p.is_published ? "" : "alt"}`} onClick={() => patch(p, { is_published: !p.is_published })}>
              {p.is_published ? "Published" : "Hidden: tap to publish"}
            </button>
            {p.answer_file ? (
              <button className="btn alt" onClick={() => patch(p, { show_answer: !p.show_answer })}>
                {p.show_answer ? "Answer key: shown" : "Answer key: hidden"}
              </button>
            ) : (
              <label className="btn alt">Add answer key
                <input type="file" accept=".pdf,application/pdf" hidden onChange={(e) => {
                  const form = new FormData(); form.append("answer_file", e.target.files[0]);
                  act(() => call(`papers/${p.id}/`, { method: "PATCH", form }), "Answer key added. Tap it to show it to students.");
                }} />
              </label>
            )}
            <a className="btn alt" href={new URL(p.paper_file, location.href).pathname} target="_blank" rel="noreferrer">View</a>
            <button className="btn danger" onClick={() => confirm(`Delete "${p.title}"?`) && act(() => call(`papers/${p.id}/`, { method: "DELETE" }), "Deleted.")}>Delete</button>
          </div>
        ))}
        {list && !list.length && <p>No papers yet for this class.</p>}
        <h3>Upload a paper</h3>
        <div className="tform">
          <select value={f.exam_type} onChange={(e) => setF({ ...f, exam_type: e.target.value })}>
            <option value="">Choose exam type</option>
            {types?.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
          </select>
          <input placeholder="Year, e.g. 2025 or 2024-25" value={f.year} maxLength={9} onChange={(e) => setF({ ...f, year: e.target.value })} />
          <input placeholder="Title (optional)" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
        </div>
        <div className="tform">
          <label className="check">Question paper (PDF) <input type="file" accept=".pdf,application/pdf" key={f.paper ? "p" : "n"} onChange={(e) => setF({ ...f, paper: e.target.files[0] })} /></label>
          <label className="check">Answer key (optional) <input type="file" accept=".pdf,application/pdf" key={f.answer ? "a" : "b"} onChange={(e) => setF({ ...f, answer: e.target.files[0] })} /></label>
          <button className="btn" disabled={busy || !f.exam_type || !f.year.trim() || !f.paper} onClick={upload}>{busy ? "Uploading…" : "Upload"}</button>
        </div>
        <p className="hint">PDF only, 25 MB maximum. Leave the title empty to get one like "Unit Test 2025".</p>
      </div>
      <div className="panel">
        <h2>Exam types</h2>
        <Note msg={tMsg} />
        {types?.map((x) => (
          <div className="row" key={x.id}>
            <span>{x.label}</span>
            <button className="btn danger" onClick={() => confirm(`Delete exam type "${x.label}"?`) && actT(() => call(`exam-types/${x.id}/`, { method: "DELETE" }), "Deleted.")}>Delete</button>
          </div>
        ))}
        <h3>Add an exam type</h3>
        <div className="tform">
          <input list="groups" placeholder="Group, e.g. Government" value={t.group} onChange={(e) => setT({ ...t, group: e.target.value })} />
          <datalist id="groups"><option value="Zaitoon" /><option value="Government" /></datalist>
          <input placeholder="Name, e.g. Model Exam" value={t.name} onChange={(e) => setT({ ...t, name: e.target.value })} />
          <button className="btn" disabled={!t.name.trim()} onClick={async () => {
            if (await actT(() => call("exam-types/", { method: "POST", json: { name: t.name.trim(), group: t.group.trim(), order: (types?.length || 0) + 1 } }), "Exam type added.")) setT({ ...t, name: "" });
          }}>Add</button>
        </div>
      </div>
    </>
  );
}

export default function Teacher() {
  const [me, setMe] = useState(undefined);
  const [view, setView] = useState({ name: "courses" });
  useEffect(() => { call("me/").then((d) => setMe(d.username), () => setMe(null)); }, []);
  const v = view;
  const crumbs = [["Classes", { name: "courses" }]];
  if (v.course) crumbs.push([v.course.label, { name: "chapters", course: v.course }]);
  if (v.chapter) crumbs.push([`${v.chapter.number}. ${v.chapter.title}`, { name: "chapter", course: v.course, chapter: v.chapter }]);
  if (v.quiz) crumbs.push([v.quiz.title, v]);
  if (v.name === "papers") crumbs.push(["Question papers", v]);
  return (
    <>
      <div className="tbar">
        <b>Z CS Teacher panel</b>
        <span>
          <a href="#/">Student site</a>
          {me && <button onClick={() => call("logout/", { method: "POST" }).finally(() => setMe(null))}>Log out ({me})</button>}
        </span>
      </div>
      <main>
        {me === undefined && <p>Loading…</p>}
        {me === null && <Login onDone={setMe} />}
        {me && (
          <>
            <nav className="crumbs" aria-label="Where you are">
              {crumbs.map(([label, target], i) => (
                <button key={i} disabled={i === crumbs.length - 1} onClick={() => setView(target)}>{label}</button>
              ))}
            </nav>
            {v.name === "courses" && <Courses go={setView} />}
            {v.name === "chapters" && <Chapters course={v.course} go={setView} />}
            {v.name === "chapter" && <Chapter course={v.course} chapter={v.chapter} go={setView} />}
            {v.name === "quiz" && <Quiz quiz={v.quiz} />}
            {v.name === "papers" && <Papers course={v.course} />}
          </>
        )}
      </main>
    </>
  );
}
