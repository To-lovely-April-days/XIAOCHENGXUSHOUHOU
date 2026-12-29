# v2.32 · 工程师自己申请补卡，售后主管审批

后台和小程序都有改动，小程序要重新上传（版本号 2.32.0）。数据库不用升级。

## 规则

忘了打离场卡（到场后当天没有离场卡，过了当天就算「缺卡」），原来只能找主管补录。现在：

- **工程师本人**在工单详情顶部那张「缺离场卡」的卡片上点「申请补卡」，填离场时间和原因提交。
- **售后主管**在首页「待处理 → 申请」里看到，进工单点「同意」或「驳回」；电脑后台的工单详情里也能批。
  - 同意：按申请的时间补上离场卡，这一天的工时重新计算。补上的卡仍然标成补录，原因后面带「（某某 申请）」，导出时照样单独标注。
  - 驳回：保持缺卡，可以写一句原因；工程师可以改了再申请。
- 主管**不用等申请**，仍然可以像原来一样直接补录；直接补了，那条还在等的申请自动撤销。
- 只能给**自己的**缺卡申请；同一次缺卡同时只能有一条申请在等审批；提交后本人可以撤回。
- 离场时间的规则和主管补录一样：晚于到场、和到场同一天、不晚于现在、不晚于本人之后的下一次打卡。
- 今天的到场还在计时的，不算缺卡，直接打离场卡。
- 改派、转交后，原来那个人的补卡申请不会跟着撤销（缺卡是跟人走的）。
- 申请满 3 天没批，和其他申请一样每 3 天提醒一次售后主管（v2.31）。
- 有缺卡的工单仍然不能闭环；有补卡申请的缺卡在主管首页只出现在「申请」里，不再在「打卡异常」里重复列一条。

## 技术

- `OrderRequestType.SupplementPunch`（新申请类型，库里存的是名字，不用迁移）；申请内容放在 `OrderRequest.Payload`（`SupplementPayload`：到场打卡、到场时间、离场时间）。
- `Services/OrderSupplementService.cs`：`OrderService.RequestSupplement`（`POST /api/orders/{id}/supplement-requests`）、`ApproveSupplement`、`CancelSupplementRequests`。同意 / 驳回 / 撤回走原来的申请接口。
- 详情 `issueDetails[]` 多 `canRequestSupplement`、`hasPendingSupplement`；`requests[]` 多 `punchId`、`arriveTime`、`leaveTime`；主管首页待办多 `SupplementRequest`。
- 小程序：`pages/order-detail`（申请入口复用补录表单）、`components/home-supervisor`、`pages/hours`（提示文字）。
- 电脑后台：申请卡片和确认弹窗认得「补卡申请」。
- 测试 `V36SupplementRequestTests`。
