// Optional Chromium sampling. Extract only durations from the thread that
// drives requestAnimationFrame. Keep raw browser events out of the report.
const watched = [
  'FireAnimationFrame',
  'MinorGC',
  'MajorGC',
  'GLES2::ReadPixels',
  'LayerTreeHost::DoUpdateLayers',
]
function distribution(us) {
  const count = us.length
  us.sort((a, b) => a - b)
  const pick = (p) => (count ? us[Math.min(count - 1, Math.floor(count * p))] / 1000 : null)
  return {
    count,
    medianMs: pick(0.5),
    p95Ms: pick(0.95),
    maxMs: pick(1),
    overBudget: us.filter((value) => value > 1e6 / 60).length,
  }
}

export async function traceFrames(page) {
  const session = await page.context().newCDPSession(page)
  const threads = new Map()
  session.on('Tracing.dataCollected', ({ value }) => {
    for (const event of value) {
      if (event.ph !== 'X' || !watched.includes(event.name)) continue
      const id = event.pid + '/' + event.tid
      let thread = threads.get(id)
      if (!thread) {
        thread = Object.fromEntries(watched.map((key) => [key, []]))
        threads.set(id, thread)
      }
      thread[event.name].push(event.dur)
    }
  })
  const finished = new Promise((resolve) => session.once('Tracing.tracingComplete', resolve))
  await session.send('Tracing.start', {
    categories: 'devtools.timeline,v8,cc,gpu',
    options: 'record-until-full',
  })
  return async () => {
    await session.send('Tracing.end')
    const completion = await finished
    await session.detach()
    if (completion.dataLossOccurred) throw Error('Trace data overflow. Reduce BENCH_MS and retry.')
    const thread = [...threads.values()].sort(
      (a, b) => b.FireAnimationFrame.length - a.FireAnimationFrame.length,
    )[0]
    if (!thread?.FireAnimationFrame.length) throw Error('No Chromium animation callbacks in this trace')
    const report = Object.fromEntries(watched.map((key) => [key, distribution(thread[key])]))
    console.log('Chromium renderer thread. Tracing adds overhead.')
    console.table(report)
    return report
  }
}
