(() => {
  const el = id=>document.getElementById(id);
  const page=el('tabel-drh'), scroll=el('matrix-scroll'), query=el('matrix-search');
  const unit=el('matrix-unit'), jump=el('matrix-jump'), message=el('matrix-message');
  const refresh=el('matrix-refresh');
  let model, version=0;

  function clear() {
    version++;
    model=null;
    scroll.replaceChildren();
    scroll.scrollLeft=scroll.scrollTop=0;
    query.value='';
    unit.replaceChildren(new Option('Semua utusan',''));
    jump.value='1';
    message.textContent='';
  }
  function table(rows,columns) {
    const grid=document.createElement('table');
    const head=grid.createTHead();

    const header=head.insertRow();
    for (const col of columns) {
      const th=document.createElement('th');
      th.scope='col';
      th.textContent=(col+1)+'. '+model.labels[col];
      header.append(th);
    }
    const body=grid.createTBody();
    for (const values of rows) {
      const row=body.insertRow();
      for (const col of columns) {
        const cell=document.createElement(col===0?'th':'td');
        if (col===0) cell.scope='row';
        cell.textContent=values[col] || '—';
        row.append(cell);
      }
    }
    return grid;
  }
  function filtered() {
    const text=query.value.trim().toLowerCase();
    return model.values.filter(row=>(!unit.value || row[1]===unit.value) &&
      (!text || [row[0],row[2]].some(v=>v.toLowerCase().includes(text))));
  }
  function move() {
    const headers=scroll.querySelectorAll('thead th');
    const target=headers[Number(jump.value)-1];
    if (target) scroll.scrollLeft=Math.max(0,target.offsetLeft-headers[0].offsetWidth);
  }
  function render() {
    if (!model) return;
    const rows=filtered();
    message.textContent=rows.length+' dari '+model.values.length+' peserta · '+(rows.length?'Geser tabel untuk melihat jawaban lainnya.':'Tidak ada DRH yang cocok.');
    scroll.replaceChildren();
    if (rows.length) scroll.append(table(rows,model.labels.map((_,i)=>i)));
    scroll.scrollTop=0;
    move();
  }
  async function load() {
    clear();
    if (page.hidden || !browserSessionReady || !browserSessionIsAdmin) return;
    const v=++version;
    query.disabled=unit.disabled=jump.disabled=refresh.disabled=true;
    message.textContent='Memuat jawaban DRH…';
    try {
      const result=await requestApi('admin.members.table',{token:browserSessionToken});
      if (v!==version) return;
      if (!result.ok || result.labels.length!==56 || result.values.some(row=>row.length!==56)) {
        clear();
        message.textContent=result.error==='FORBIDDEN'?'Izin tabel tidak tersedia.':
          'Data DRH tidak lengkap. Periksa pasangan ID peserta dan DRH.';
        return;
      }
      model=result;
      const units=[...new Set(model.values.map(row=>row[1]).filter(Boolean))].sort();
      for (const name of units) unit.add(new Option(name,name));
      render();
    } catch {
      if (v===version) {
        clear();
        message.textContent='Gagal memuat data. Periksa koneksi lalu muat ulang.';
      }
    } finally {
      if (v===version || !model) refresh.disabled=false;
      if (v===version) query.disabled=unit.disabled=jump.disabled=false;
    }
  }
  query.oninput=unit.onchange=render;
  jump.onchange=move;
  refresh.onclick=()=>load();
  window.addEventListener('hashchange',()=>load());
  window.addEventListener('melati-session-change',()=>load());
  window.addEventListener('pagehide',clear);
  window.addEventListener('pageshow',e=>{if(e.persisted) load();});
  load();
})();
