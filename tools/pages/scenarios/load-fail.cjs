// 網路差，其中一個程式檔載不到：要說連不上，不能一直停在「載入中」（ISSUES.md AV-07）
module.exports = async (w) => {
  w.offline = /shared\/util\.js$/;
  for (const page of ['charades', 'admin-game', 'room']) {
    const d = await w.open(page, page + '.html');
    await d.sees('連不上，重新整理再試');
  }
  w.expectProblem(/util\.js|ERR_FAILED|Failed to load/);
};
