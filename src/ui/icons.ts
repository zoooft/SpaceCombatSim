const symbols:Record<string,string>={
  start:'<path fill="currentColor" stroke="none" d="M4 2.5 22 12 4 21.5 7.4 12Z"/>',
  next:'<path d="M5 4l8 8-8 8M13 4l8 8-8 8"/>',
  missions:'<path d="m5 8 12-5 4 11-9 7-9-5Z"/><circle cx="5" cy="8" r="2.5" fill="currentColor"/><circle cx="17" cy="3.5" r="2" fill="currentColor"/><circle cx="21" cy="14" r="2.3" fill="currentColor"/><circle cx="12" cy="21" r="1.7" fill="currentColor"/><path d="m5 8 16 6M12 21l5-17"/>',
  control:'<path d="M9 4h6l2 4h2l3 9-2 3-5-4H9l-5 4-2-3 3-9h2Z"/><path d="M6 12h4m-2-2v4m6-1h.4m2.6-3h.4"/>',
  keyboard:'<path d="M3 5h18l1 1v12H2V6Z M6 9h.2m3.8 0h.2m3.8 0h.2m3.8 0h.2M6 12h.2m3.8 0h.2m3.8 0h.2m3.8 0h.2M8 15h8"/>',
  settings:'<path d="M14 2h-4L9 5l-2 1-3-.4-2 3.7 2.2 2v2L2 15l2 3.5 3-.5 2 1 1 3h4l1-3 2-1 3 .5 2-3.5-2.2-1.9v-2L22 9l-2-3.4-3 .4-2-1z"/><circle cx="12" cy="12" r="3.7"/>',
  sound:'<path d="M3 9h4l5-5v16l-5-5H3zM15.5 8a6 6 0 0 1 0 8M18.5 5a10 10 0 0 1 0 14"/>',
  mute:'<path d="M3 9h4l5-5v16l-5-5H3zM16 9l6 6m0-6-6 6"/>',
  full:'<path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5"/>',
  shrink:'<path d="M9 4v5H4m11-5v5h5m-5 11v-5h5M9 20v-5H4"/>',
  chev:'<path d="m8 4 8 8-8 8"/>',
  back:'<path d="m10 5-7 7 7 7M4 12h17"/>',
  lock:'<path d="M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3m-4 4v3"/>',
  node:'<path d="m12 1 9.5 5.5v11L12 23 2.5 17.5v-11Z"/><path d="M12 6.5v11M7.2 9.2l9.6 5.6m0-5.6-9.6 5.6"/>',
  check:'<path d="M3 12l6 6L21 5"/>',
  plus:'<path d="M5 12h14M12 5v14"/>',
  gear:'<path d="M2 6h5m3 0h12M2 12h12m3 0h5M2 18h5m3 0h12M8 4v4m8 2v4m-8 2v4"/>',
  close:'<path d="m5 5 14 14M19 5 5 19"/>',
  code:'<path d="m7 7-5 5 5 5M17 7l5 5-5 5M14 4l-4 16"/>',
  compass:'<circle cx="12" cy="12" r="9"/><path d="m16 6-2 8-7 4 3-8Z"/>',
}
export function icon(name:string) {
  return `<svg aria-hidden="true" class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round">${symbols[name]||''}</svg>`
}
export const mark=`<svg class="emblem" aria-hidden="true" viewBox="0 0 70 56" fill="currentColor"><path d="M35 2 67 44 41 31 35 16 29 31 3 44Z"/><path d="M35 27 44 43 35 54 26 43Z"/></svg>`

export const logo=`<svg class="wordmark" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Riftwing" viewBox="0 0 762 106">
<defs>
  <linearGradient id="ink" x1="0" y1="0" x2=".1" y2="1">
    <stop stop-color="#fff"/><stop offset=".63" stop-color="#f2f7fc"/><stop offset="1" stop-color="#b5c9dd"/>
  </linearGradient>
</defs>
<g transform="translate(24 3) skewX(-12)" fill="url(#ink)" fill-rule="evenodd">
 <path d="M0 0H85L101 16V48L85 64H76L105 100H73L46 65H27V100H0ZM27 21V44H70L75 39V26L70 21Z"/>
 <path d="M114 0H142V100H114Z"/>
 <path d="M157 0H249V22H184V41H239V63H184V100H157Z"/>
 <path d="M257 0H356V22H320V100H293V22H257Z"/>
 <path d="M361 0H389L401 65L424 20H444L467 65L480 0H507L486 100H458L434 56L410 100H383Z"/>
 <path d="M513 0H541V100H513Z"/>
 <path d="M556 0H582L637 61V0H663V100H637L582 40V100H556Z"/>
 <path d="M676 17L693 0H775V22H710L703 29V71L710 78H750V61H723V41H776V100H693L676 83Z"/>
</g></svg>`.replace('0 0 762 106','0 0 802 106')

