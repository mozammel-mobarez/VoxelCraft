// Arrange the multiplayer shell around the existing controls so events,
// saved preferences and keyboard bindings remain shared with the local game.
function arrangeServerMenu(){
  const menu=document.getElementById('menu');
  const panel=menu.querySelector('.panel');
  const el=id=>document.getElementById(id);
  const [actions,options]=menu.querySelectorAll('.col');
  const art=document.createElement('section');
  art.id='landscape';
  art.innerHTML='<canvas aria-hidden="true"></canvas><div><h1>Voxel<span>Craft</span></h1><p>Build a home. Open a shop. Trade with friends.</p></div>';
  paintLandscape(art.firstChild);
  const auth=document.createElement('section');
  auth.id='welcome';
  auth.innerHTML='<small>Multiplayer</small><h2>Enter the world</h2><p>Sign in with your player name. New names create a free account.</p>';
  const fields=['mpUsername','mpPassword','mpName'];
  for(const [i,id] of fields.entries()){
    const input=el(id),group=input.closest('.opt');
    const label=group.querySelector('label');
    label.htmlFor=id;label.textContent=['Username','Password','Display name (optional)'][i];
    input.placeholder=['3–24 letters, numbers or _','At least 6 characters','Same as username'][i];
    input.addEventListener('keydown',e=>{
      if(e.key==='Enter'&&!e.isComposing){e.preventDefault();el('btnMpConnect').click()}
    });
    auth.append(group);
  }
  el('btnMpConnect').textContent='Play VoxelCraft   →';
  auth.append(el('btnMpConnect'));
  const status=el('mpStatus');
  status.setAttribute('role','status');
  const home=document.createElement('section');
  home.id='gameHome';
  home.innerHTML='<header><h1>Voxel<span>Craft</span></h1></header><div id="playRow"><button class="btn" id="showLand">World map</button></div><div id="destinations"></div>';
  home.querySelector('header').append(el('walletStatus'));
  home.querySelector('#playRow').prepend(el('btnResume'));
  home.querySelector('#showLand').onclick=()=>{menu.classList.remove('show');toggleWorldMap(true)};
  const cards=home.querySelector('#destinations');
  for(const [title,buttons] of [
    ['Build',[['Store','Prefab store'],['Construction','Hire builders']]],
    ['Trade',[['Market','Property market'],['Rental','Rentals'],['Auction','Land auctions']]],
    ['Manage',[['Business','Businesses'],['Company','Companies']]]
  ]){
    const group=document.createElement('div'),h=document.createElement('h2');
    h.textContent=title;group.append(h);
    for(const [id,label] of buttons){
      const button=el('btn'+id+'Open');
      button.textContent=label;button.classList.remove('green');group.append(button);
    }
    cards.append(group);
  }
  const prefs=document.createElement('details');
  prefs.innerHTML='<summary>Settings and controls</summary>';
  options.prepend(el('networkMode').closest('.opt'),el('btnFull'));
  options.querySelector('#sDay').closest('.opt').hidden=true;
  for(const line of options.querySelectorAll('.keys div')){
    if(['T','C'].includes(line.firstElementChild?.textContent))line.remove();
  }
  prefs.append(options);
  home.append(prefs,el('mpPlayers'),el('btnMpDisconnect'));
  // Retain the hidden local controls for scripts sharing the same DOM.
  panel.querySelector('h1').remove();panel.querySelector('.sub').remove();
  actions.parentElement.style.display='none';
  panel.prepend(art,auth,home);
  const setView=show=>{
    menu.classList.toggle('signIn',show);
    if(show)auth.append(status);else home.querySelector('header').after(status);
    if(show)prefs.open=false;
  };
  setView(true);
  return setView;
}
