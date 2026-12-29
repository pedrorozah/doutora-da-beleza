// Original Magic Patterns one-shot reveal + measured sticky booking journey.
export function initEditorialMotion() {
  const reduce=matchMedia('(prefers-reduced-motion: reduce)');
  const $=id=>document.getElementById(id);
  const pending=new Map(),registered=new WeakSet();
  let frame=0;
  const schedule=()=>{if(!frame)frame=requestAnimationFrame(()=>{frame=0;update()})};
  const show=el=>{el.dataset.mpPhase='shown';pending.get(el)?.observer?.disconnect();pending.delete(el)};
  const reveal=(el,anchor=el,at=.8,visible=.3)=>{
    if(!el||!anchor||registered.has(el)||!anchor.getClientRects().length)return;
    registered.add(el);
    if(reduce.matches||!window.IntersectionObserver||document.documentElement.scrollHeight-innerHeight-scrollY<=0)return;
    el.dataset.mpPhase='hidden';
    const observer=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting&&e.intersectionRatio>=Math.min(visible,innerHeight*.5/Math.max(anchor.offsetHeight,1))))show(el)},{threshold:Math.min(visible,innerHeight*.5/Math.max(anchor.offsetHeight,1))});
    pending.set(el,{anchor,at,observer});observer.observe(anchor);el.addEventListener('focusin',()=>show(el),{once:true});
  };
  const track=$('booking-track'),panel=$('booking-panel'),content=$('booking-content'),timeline=$('booking-timeline'),section=$('como-funciona');
  const steps=[...document.querySelectorAll('[data-booking-step]')];
  function measureBooking(){
    if(!track||!steps.length)return;
    const view=Math.min(innerHeight,document.documentElement.clientHeight),header=document.querySelector('header')?.getBoundingClientRect().height||83;
    const avail=view-header,height=content.offsetHeight,starts=[0];
    if(timeline.offsetTop>0){content.querySelectorAll('[data-pin-start]').forEach(el=>{if(el.getClientRects().length)starts.push(el.getBoundingClientRect().top-content.getBoundingClientRect().top)});starts.push(timeline.offsetTop)}
    let pin=null;
    if(!reduce.matches)outer:for(const gap of [88,12])for(const start of starts){
      const spare=avail-(height-start)-12-gap;if(spare<0)continue;
      if(start===0){const free=avail-height,below=Math.max(free/2,gap);pin={offset:0,above:free-below,below}}
      else pin={offset:12-start,above:0,below:gap+spare};break outer;
    }
    const pad=getComputedStyle(section),pt=parseFloat(pad.paddingTop),pb=parseFloat(pad.paddingBottom),travel=view*.9;
    if(pin){const lift=Math.min(pt,pin.above);Object.assign(track.style,{marginTop:-lift+'px',marginBottom:-Math.min(pb,pin.below)+'px'});Object.assign(panel.style,{position:'sticky',top:header+pin.offset+'px',paddingTop:pin.above+'px',paddingBottom:pin.below+'px'});track.style.height=panel.offsetHeight+travel+view*.12+'px';section.style.scrollMarginTop=(pin.offset===0?0:24)-(pt-lift)+'px'}
    else{['margin-top','margin-bottom','height'].forEach(n=>track.style.removeProperty(n));['position','top','padding-top','padding-bottom'].forEach(n=>panel.style.removeProperty(n));section.style.scrollMarginTop=24-pt+'px'}
    const dots=steps.map(step=>{const dot=step.querySelector('[data-step-dot]');return step.offsetTop+dot.offsetTop+dot.offsetHeight/2});
    const first=dots[0],len=dots.at(-1)-first,last=timeline.getBoundingClientRect().top+first+len,remaining=Math.max(document.documentElement.scrollHeight-innerHeight-scrollY,0);
    const raw=reduce.matches?len:pin?(header+pin.offset-track.getBoundingClientRect().top)/travel*len:Math.max(innerHeight*.6,last-remaining)-(last-len);
    timeline.style.setProperty('--line-top',first+'px');timeline.style.setProperty('--line-height',len+'px');timeline.style.setProperty('--line-fill',Math.max(0,Math.min(raw,len))+'px');
    steps.forEach((step,i)=>step.classList.toggle('is-active',raw>=dots[i]-first-1));
  }
  function register(){
    reveal($('map-drop'),$('map-drop-anchor'),.65,.9);
    reveal($('booking-intro'));reveal(timeline);
    reveal($('public-packages-section'),$('public-packages-section'),.65,.25);
    reveal($('stories-reveal'),$('stories-reveal'),.65,.5);
  }
  function update(){register();measureBooking();for(const [el,{anchor,at}] of pending){const r=anchor.getBoundingClientRect();if(reduce.matches||(r.top<innerHeight*at&&r.bottom>0)||scrollY+innerHeight>=document.documentElement.scrollHeight-1)show(el)}}
  $('booking-intro')?.querySelectorAll(':scope > *').forEach((el,i)=>el.style.setProperty('--order',i));
  steps.forEach((el,i)=>el.style.setProperty('--order',i+1));
  window.addEventListener('scroll',schedule,{passive:true,capture:true});window.addEventListener('resize',schedule);window.addEventListener('load',schedule);window.addEventListener('procedures-loaded',schedule);window.addEventListener('prototype-decks-ready',schedule);reduce.addEventListener('change',schedule);
  if(window.ResizeObserver){const ro=new ResizeObserver(schedule);[content,$('testimonials-grid'),$('public-packages-grid'),document.body].filter(Boolean).forEach(el=>ro.observe(el))}
  register();measureBooking();requestAnimationFrame(()=>requestAnimationFrame(schedule));
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',initEditorialMotion,{once:true});else initEditorialMotion();
