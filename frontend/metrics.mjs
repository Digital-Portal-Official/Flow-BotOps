export const requested = run => run.created || run.createdAt;
export const finished = run => run.finished || (["success","cancelled","failed"].includes(run.status) ? run.updatedAt : null);
export function duration(run) {
  const ms = Date.parse(finished(run)) - Date.parse(run.started);
  return Number.isFinite(ms) && ms >= 0 ? ms : null;
}
export function seconds(ms) {
  return ms == null ? "—" : ms < 1000 ? ms+" ms" : (ms/1000).toFixed(1)+" s";
}
export function statistics(runs, sample, now=new Date()) {
  const completed = runs.filter(r=>["success","failed"].includes(r.status));
  const passed = completed.filter(r=>r.status==="success").length;
  const times = completed.map(duration).filter(ms=>ms!==null);
  const timestamps = runs.map(r=>Date.parse(requested(r))).filter(Number.isFinite);
  const end = sample && timestamps.length ? new Date(Math.max(...timestamps)) : new Date(now);
  const days = Array.from({length:7},(_,i)=>{
    const day = new Date(end);
    day.setDate(day.getDate()-6+i);
    const count = timestamps.filter(t=>new Date(t).toDateString()===day.toDateString()).length;
    return {day,count};
  });
  return {days, passed, total:completed.length, timed:times.length,
    rate:completed.length ? Math.round(100*passed/completed.length)+"%" : "—",
    mean:times.length ? times.reduce((a,b)=>a+b,0)/times.length : null};
}
