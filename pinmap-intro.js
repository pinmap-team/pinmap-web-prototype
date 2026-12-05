// Shown after account sign-in and when replayed from the guide.
function showPinmapIntro(main, enterApp, onExit, onBack) {
  const scenes = [
    {
      id:'search', name:'저장 검색', title:['그때 저장한 콘텐츠가 있나요?', '바로 찾아보세요.'],
      description:['저장해 둔 글을 검색해 보세요.', '필요할 때 다시 꺼내 볼 수 있어요.'],
      alt:'북마크 더미에서 민트색 핀을 찾아낸 사람'
    },
    {
      id:'nearby', name:'근처 알림', title:['찜해 둔 장소가 있어요.', '바로 이 근처예요.'],
      description:['저장한 장소에 가까워지면 알려드려요.'],
      preview:'저장한 장소가 근처에 있어요!',
      alt:'카페 앞에서 핀맵 알림을 확인하는 사람'
    },
    {
      id:'deadline', name:'마감 알림', title:['가고 싶던 전시가 있나요?', '끝나기 전에 챙겨요.'],
      description:['저장한 전시의 마감일이 다가와요.', '핀맵이 미리 알려드려요.'],
      preview:'저장한 전시가 3일 뒤 끝나요.',
      alt:'달력에 민트색 핀을 꽂는 사람'
    }
  ];
  const duration = 3500;
  let step = 0, elapsed = 0, last = performance.now(), frame = 0;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  main.dataset.screen = 'story';
  const story = document.createElement('section');
  story.className = 'pm-story';
  story.setAttribute('aria-label','핀맵 소개');
  story.innerHTML = `<nav aria-label="장면 선택">${scenes.map(({name}) => `<button type="button" aria-label="${name} 보기"><i aria-hidden="true"><b></b></i></button>`).join('')}</nav>
    <div class="story-copy" aria-live="polite" aria-atomic="true">
      <h1 tabindex="-1"></h1><p></p>
    </div>
    <div class="story-stage">
      <figure class="story-artwork"><img width="1000" height="1000" alt=""></figure>
      <div class="story-preview" aria-hidden="true" hidden>
        <span class="story-app-icon"></span>
        <div><b>Pinmap</b><span></span></div>
        <i>${icon('bell')}</i>
      </div>
    </div>
    <footer>${onExit ? '<button type="button" class="story-exit filled">종료하기</button>' : `${onBack ? '<button type="button" class="story-back">이전</button>' : ''}<button type="button" class="story-start filled">다음</button>`}</footer>`;
  main.append(story);
  const select = selector => story.querySelector(selector);
  const bars = [...story.querySelectorAll('nav button')];
  const start = select('.story-start');
  const stage = select('.story-stage');
  const preview = select('.story-preview');
  const title = select('.story-copy h1');
  const description = select('.story-copy p');
  let previewMotion;
  const illustration = select('.story-artwork img');
  function drawProgress() {
    bars.forEach((bar,i) => {
      const fill = i < step ? 1 : i === step ? (reducedMotion ? 1 : elapsed / duration) : 0;
      bar.querySelector('b').style.transform = `scaleX(${fill})`;
    });
  }
  function show(i) {
    step = i;
    elapsed = 0;
    last = performance.now();
    const scene = scenes[i];
    story.dataset.scene = scene.id;
    title.textContent = scene.title.join('\n');
    description.textContent = scene.description.join('\n');
    illustration.src = 'img/onboarding-story/' + scene.id + '.jpg';
    illustration.alt = scene.alt;
    preview.hidden = !scene.preview;
    select('.story-preview div span').textContent = scene.preview ?? '';
    previewMotion?.cancel();
    if(!preview.hidden && !reducedMotion){
      previewMotion = preview.animate([
        {opacity:0, transform:'translateY(20px) scale(.86)'},
        {opacity:1, transform:'translateY(-3px) scale(1.025)', offset:.7},
        {opacity:1, transform:'translateY(0) scale(1)'}
      ], {delay:480, duration:330, easing:'cubic-bezier(.2,.7,.25,1)', fill:'backwards'});
    }
    bars.forEach((bar,j) => bar.setAttribute('aria-current',i === j ? 'step' : 'false'));
    if(start) start.textContent = i === scenes.length - 1 ? '시작하기' : '다음';
    if(back) back.hidden = i !== 0;
    drawProgress();
    if(!reducedMotion&&!frame)frame = requestAnimationFrame(tick);
  }
  async function finish(button) {
    await PinmapButton.run(button, enterApp, '온보딩 저장 중');
  }
  // 2026-12-01: 이용 가이드에서 다시 볼 때는 오른쪽 위 '종료하기'로 바로 닫아요.
  // 2026-12-05: 이용 가이드에서 다시 볼 때는 아래 '종료하기' 하나만 — 누르면 이용 가이드로 돌아가요.
  if(onExit) select('.story-exit').onclick = () => { cancelAnimationFrame(frame); frame = 0; onExit(); };
  bars.forEach((bar,i) => bar.onclick = () => show(i));
  // 2026-12-01: 그림의 왼쪽을 누르면 이전 장면, 오른쪽을 누르면 다음 장면. 첫 장면 왼쪽·마지막 장면 오른쪽은 아무 일도 없어요.
  stage.addEventListener('click', event => {
    const box = stage.getBoundingClientRect();
    const next = event.clientX < box.left + box.width / 2 ? step - 1 : step + 1;
    if(next >= 0 && next < scenes.length)show(next);
  });
  // 2026-12-01: 첫 장면에만 '이전' 버튼 — 누르면 로그인 전 화면으로 돌아가요.
  const back = select('.story-back');
  if(back) back.onclick = () => { cancelAnimationFrame(frame); frame = 0; onBack(); };
  if(start) start.onclick = () => step < scenes.length - 1 ? show(step + 1) : finish(start);
  story.addEventListener('keydown', event => {
    const direction = {ArrowLeft:-1, ArrowRight:1}[event.key];
    if(!direction||event.altKey||event.ctrlKey||event.metaKey)return;
    event.preventDefault();
    const next = Math.max(0,Math.min(step+direction,scenes.length-1));
    if(next!==step)show(next);
    if(event.target.closest('nav'))bars[next].focus();
  });
  function tick(now) {
    frame = 0;
    if(!story.isConnected)return;
    const onControl = document.activeElement?.matches('.pm-story button:focus-visible');
    if(!document.hidden&&!onControl&&elapsed < duration){
      elapsed = Math.min(duration, elapsed + Math.min(50,Math.max(0,now-last)));
      drawProgress();
      if(elapsed === duration && step < scenes.length - 1)show(step + 1);
    }
    last = now;
    if(!frame&&elapsed < duration)frame = requestAnimationFrame(tick);
  }
  show(0);
  title.focus({preventScroll:true});
}
