function makeFlows(S, W, P, T, X) {
  return {
    claim: [
      { title: '打开小程序，点底部的「大厅」', who: '你', desc: '首页最上面的卡片会告诉你现在手上有没有单。没有进行中的工单时，点底部的「大厅」，或者卡片上的「去认领」，去看有哪些单等人接。',
        ops: [S('home'), W(1400), P('tab-orders'), S('hall'), W(500)] },
      { title: '在大厅里挑一张单', who: '你', desc: '每张卡片写着客户、设备、客户说的故障和服务方式。红色「紧急」的优先。上面可以按「紧急 / 现场 / 远程」筛一下。',
        ops: [S('hall'), W(900), P('f-urgent'), X({ filter: 'urgent' }), W(1300), P('f-all'), X({ filter: 'all' }), W(700)] },
      { title: '点右边的「认领」，再点确认', who: '你', desc: '点卡片右边的「认领」，弹出确认框后点「认领」。认领后这张单就由你负责，一直跟到闭环；别人就接不了了。',
        ops: [S('hall'), W(500), P('claim-1'), X({ modal: true }), W(1000), P('modal-ok'), X({ modal: false, toast: 'loading' }), W(700), X({ toast: 'ok' }), W(1000)] },
      { title: '自动进入工单详情', who: '你', desc: '认领成功后会直接打开这张工单。上面是客户和地址，中间的「总进度」写着现在到哪一步：已认领，下一步是上门后做到场打卡。',
        ops: [S('detail'), W(2200)] }
    ]
  };
}
