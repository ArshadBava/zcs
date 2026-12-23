import { useEffect, useState } from "react";
import "./papers.css";

export function CourseTabs({ id, active }) {
  return (
    <div className="tabs" role="tablist">
      <a role="tab" aria-selected={active === "chapters"} className={active === "chapters" ? "on" : ""} href={`#/course/${id}`}>Chapters</a>
      <a role="tab" aria-selected={active === "papers"} className={active === "papers" ? "on" : ""} href={`#/papers/${id}`}>Question Papers</a>
    </div>
  );
}

const path = (url) => new URL(url).pathname;

export default function Papers({ id }) {
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);
  const [type, setType] = useState(0);
  useEffect(() => {
    fetch(`/api/courses/${id}/papers/`).then((r) => (r.ok ? r.json() : Promise.reject())).then(setData, () => setFailed(true));
  }, [id]);

  const shown = data?.papers.filter((p) => !type || p.exam_type === type) || [];
  return (
    <section>
      <CourseTabs id={id} active="papers" />
      <h2>Question papers</h2>
      {failed && <p role="alert">Could not load papers. Check your connection and refresh.</p>}
      {!data && !failed && <p>Loading…</p>}
      {data && (
        <>
          {data.types.length > 1 && (
            <div className="chips">
              <button className={!type ? "on" : ""} onClick={() => setType(0)}>All</button>
              {data.types.map((t) => (
                <button key={t.id} className={type === t.id ? "on" : ""} onClick={() => setType(t.id)}>{t.label}</button>
              ))}
            </div>
          )}
          {shown.map((p) => (
            <div className="row paper" key={p.id}>
              <span><b>{p.title}</b><small>{data.types.find((t) => t.id === p.exam_type)?.label} · {p.year}</small></span>
              <a className="btn" href={path(p.paper)} target="_blank" rel="noreferrer">View</a>
              <a className="btn alt" href={path(p.paper)} download>Download</a>
              {p.answer && <a className="btn alt" href={path(p.answer)} target="_blank" rel="noreferrer">Answer key</a>}
            </div>
          ))}
          {!shown.length && <p>No question papers yet.</p>}
        </>
      )}
    </section>
  );
}
