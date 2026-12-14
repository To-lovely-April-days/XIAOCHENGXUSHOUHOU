// 账号管理（#/accounts）：注册审批（v1.5）+ 员工列表 + 新增/编辑 + 解绑微信 + 设置登录密码 + 停用/启用。
// 注册审批：GET /api/admin/registrations、POST .../{id}/approve、POST .../{id}/reject
// 数据：GET/POST /api/admin/employees、PUT /api/admin/employees/{id}、POST .../{id}/unbind、POST .../{id}/password
import * as api from '../api.js';
import { route, updateQuery } from '../router.js';
import { store, refreshCounts } from '../store.js';
import { toast, toastError, confirm } from '../ui.js';
import { fmtMDHM } from '../format.js';

// v1.7 岗位（显示用的角色）与固定部门；权限角色 role 由后端按岗位推出
const POS = {
  Engineer: '售后工程师',
  Sales: '销售',
  SalesManager: '销售主管',
  Supervisor: '售后主管',
  Admin: '管理员',
  GeneralManager: '总经理',
  Assistant: '总经理助理',
};
const ROLE_KEYS = ['Engineer', 'Sales', 'SalesManager', 'Supervisor', 'Admin', 'GeneralManager', 'Assistant'];
const ROLE_TABS = [{ key: '', label: '全部' }].concat(ROLE_KEYS.map(k => ({ key: k, label: POS[k] })));
const ROLE = Object.fromEntries(ROLE_KEYS.map(k => [k, { label: POS[k] }]));
const DEPARTMENTS = ['售后部门', '销售部门', '软件部门', '总经办'];
/** 选了岗位、还没选部门时的默认部门 */
const DEFAULT_DEPT = { Engineer: '售后部门', Supervisor: '售后部门', Sales: '销售部门', SalesManager: '销售部门', Admin: '总经办', GeneralManager: '总经办', Assistant: '总经办' };
const POS_HINT = {
  SalesManager: '销售主管能看到全部工单和价格（包括售后建的），不能指派和审批。',
  Supervisor: '售后主管在小程序里指派、审批、定价、验收；要登录电脑后台还需勾选管理员权限。',
  Admin: '管理员拥有全部权限：电脑后台、账号管理，以及小程序里售后主管能做的所有操作。',
  GeneralManager: '总经理在小程序里能看全公司的工单、客户和统计（包括价格），但只看不操作；不能登录电脑后台。',
  Assistant: '总经理助理可以登录电脑后台，进来后和管理员一样（工单、打卡、工时、文件、账号管理都能用）；在小程序里只有审批、人员、工时、我的四个菜单，看不到工单。',
};
const MOBILE_RE = /^1\d{10}$/;
// v2.27 分公司：管理员 / 总经理 / 助理固定在总部；其余岗位要归到一个分公司（带管理员权限的可以留在总部）
const HQ_POS = ['Admin', 'GeneralManager', 'Assistant'];
const HQ = 0; // 提交时 branchId = 0 表示「放到总部」

/** 密码强度：≥ 8 位且同时含字母和数字（与后端规则一致） */
function passwordError(p) {
  if (!p) return '请输入密码';
  if (p.length < 8 || !/[A-Za-z]/.test(p) || !/\d/.test(p)) return '密码至少 8 位，且需同时包含字母和数字';
  return '';
}

// ---------------------------------------------------------------- 新增 / 编辑弹窗

const AccountsEditModal = {
  name: 'AccountsEditModal',
  props: { employee: { type: Object, default: null }, branches: { type: Array, default: () => [] }, defaultBranch: { type: Number, default: null } },
  emits: ['close', 'saved'],
  data() {
    const e = this.employee;
    return {
      form: {
        // '' = 还没选；0 = 总部；其余是分公司 id
        branchId: e ? (e.branchId == null ? HQ : e.branchId) : (this.defaultBranch || (this.branches.length === 1 ? this.branches[0].id : '')),
        name: e ? e.name : '',
        phone: e ? e.phone : '',
        role: e ? (e.position || e.role) : 'Engineer',
        department: e ? (e.department || '') : '售后部门',
        isAdmin: e ? !!e.isAdmin : false,
        canApprove: e ? !!e.canApprove : false,
        enabled: e ? e.enabled !== false : true,
        password: '',
      },
      errors: {},
      serverError: '',
      saving: false,
      roleOptions: ROLE_KEYS.map(k => ({ value: k, label: ROLE[k].label })),
      posHint: POS_HINT,
    };
  },
  computed: {
    /** 部门下拉：固定四个；旧数据里的老写法保留为一个可选项，不强迫改 */
    deptOptions() {
      const cur = this.employee && this.employee.department;
      return cur && !DEPARTMENTS.includes(cur) ? DEPARTMENTS.concat([cur]) : DEPARTMENTS;
    },
    // v2.18 总经理只看不操作，不能带管理员权限
    // v2.20 总经理助理同样不带管理员权限
    adminLocked() { return this.form.role === 'Admin' || this.form.role === 'GeneralManager' || this.form.role === 'Assistant' || this.isSelf; },
    adminOn() { return this.form.role === 'Admin' || (this.form.role !== 'GeneralManager' && this.form.role !== 'Assistant' && this.form.isAdmin); },
    isEdit() { return !!this.employee; },
    isSelf() { return this.isEdit && store.user && store.user.id === this.employee.id; },
    // ---- v2.27 分公司
    hasBranches() { return this.branches.length > 0 || (this.isEdit && this.employee.branchId != null); },
    /** 我自己是不是总部的（只有总部的管理员能把人调到别的分公司 / 放到总部） */
    iAmHq() { return !(store.user && store.user.branchId != null); },
    hqFixed() { return HQ_POS.includes(this.form.role); },
    /** 下拉里的分公司：启用的 + 这个人现在所在的（就算已停用也留着，不强迫改） */
    branchOptions() {
      const list = this.branches.slice();
      const e = this.employee;
      if (e && e.branchId != null && !list.some(b => b.id === e.branchId)) list.push({ id: e.branchId, name: (e.branchName || '原分公司') + '（已停用）' });
      return list;
    },
    branchHint() {
      if (this.hqFixed) return '管理员、总经理、总经理助理属于总部，能看到所有分公司';
      if (!this.iAmHq) return '你只能管理本分公司的账号；要调到别的分公司请找总部的管理员';
      if (this.form.branchId === HQ) return '放在总部的管理员能看到、能操作所有分公司的工单';
      if (this.isEdit && this.employee.branchId != null && this.form.branchId !== this.employee.branchId)
        return '调过去之后他看到的是新分公司的工单；以前建的单、名下的客户留在原来的分公司，手上没干完的单还能继续干';
      return '只看得到本分公司的工单和客户，新建的工单归这个分公司';
    },
    phoneChanged() { return this.isEdit && this.employee.bound && this.form.phone.trim() !== this.employee.phone; },
  },
  methods: {
    validate() {
      const f = this.form;
      const errors = {};
      const name = f.name.trim();
      if (!name) errors.name = '请填写姓名';
      else if (name.length > 20) errors.name = '姓名不能超过 20 个字';
      const phone = f.phone.trim();
      if (!phone) errors.phone = '请填写手机号';
      else if (!MOBILE_RE.test(phone)) errors.phone = '请填写 11 位手机号';
      if (!f.role) errors.role = '请选择角色';
      if (!f.department) errors.department = '请选择部门';
      if (this.hasBranches && !this.hqFixed) {
        if (f.branchId === '') errors.branchId = '请选择所属分公司';
        else if (f.branchId === HQ && !this.adminOn) errors.branchId = '只有带管理员权限的账号可以放在总部，其他人请选一个分公司';
      }
      if (!this.isEdit && f.password) { const pe = passwordError(f.password); if (pe) errors.password = pe; }
      this.errors = errors;
      return !Object.keys(errors).length;
    },
    onRoleChange() {
      this.clearError('role');
      if (!this.isEdit) this.form.department = DEFAULT_DEPT[this.form.role] || this.form.department;
    },
    clearError(k) { if (this.errors[k]) this.errors = { ...this.errors, [k]: '' }; this.serverError = ''; },
    async submit() {
      if (this.saving || !this.validate()) return;
      const f = this.form;
      const body = { name: f.name.trim(), phone: f.phone.trim(), position: f.role, department: f.department, isAdmin: this.adminOn, canApprove: !!f.canApprove };
      // 分公司的管理员不传（后端固定归到他自己的分公司）；总部岗位不传（后端固定放总部）
      if (this.hasBranches && this.iAmHq && !this.hqFixed && f.branchId !== '') body.branchId = f.branchId;
      this.saving = true;
      this.serverError = '';
      try {
        let saved;
        if (this.isEdit) {
          saved = await api.admin.updateEmployee(this.employee.id, { ...body, enabled: f.enabled });
          toast('已保存', 'success');
        } else {
          saved = await api.admin.createEmployee(f.password ? { ...body, password: f.password } : body);
          toast('已新增账号', 'success');
        }
        this.$emit('saved', saved);
      } catch (err) {
        if (err && err.code === 40100) return;
        this.serverError = (err && err.message) || '保存失败';
      } finally {
        this.saving = false;
      }
    },
  },
  template: `<Modal :title="isEdit ? '编辑账号' : '新增账号'" :width="520" persistent @close="$emit('close')">
    <form class="form-grid" novalidate @submit.prevent="submit">
      <label class="field">
        <span class="field-label">姓名<span class="req">*</span></span>
        <input class="input" :class="{ invalid: errors.name }" v-model="form.name" maxlength="20" placeholder="员工真实姓名"
          autocomplete="off" @input="clearError('name')">
        <span v-if="errors.name" class="field-error">{{ errors.name }}</span>
      </label>
      <label class="field">
        <span class="field-label">手机号<span class="req">*</span></span>
        <input class="input num" :class="{ invalid: errors.phone }" v-model="form.phone" maxlength="11" inputmode="numeric"
          placeholder="11 位手机号" autocomplete="off" @input="clearError('phone')">
        <span v-if="errors.phone" class="field-error">{{ errors.phone }}</span>
        <span v-else-if="phoneChanged" class="field-hint text-warn">修改手机号后，员工需用新手机号重新登录</span>
      </label>
      <label class="field">
        <span class="field-label">角色<span class="req">*</span></span>
        <select class="select" :class="{ invalid: errors.role }" v-model="form.role" :disabled="isSelf" @change="onRoleChange">
          <option v-for="o in roleOptions" :key="o.value" :value="o.value">{{ o.label }}</option>
        </select>
        <span v-if="errors.role" class="field-error">{{ errors.role }}</span>
        <span v-else-if="isSelf" class="field-hint">不能修改自己的角色</span>
        <span v-else-if="posHint[form.role]" class="field-hint">{{ posHint[form.role] }}</span>
      </label>
      <label class="field">
        <span class="field-label">部门<span class="req">*</span></span>
        <select class="select" :class="{ invalid: errors.department }" v-model="form.department" @change="clearError('department')">
          <option value="" disabled>请选择</option>
          <option v-for="d in deptOptions" :key="d" :value="d">{{ d }}</option>
        </select>
        <span v-if="errors.department" class="field-error">{{ errors.department }}</span>
      </label>
      <label v-if="hasBranches" class="field span-2">
        <span class="field-label">所属分公司<span class="req">*</span></span>
        <select v-if="hqFixed" class="select" disabled><option>总部</option></select>
        <select v-else class="select" :class="{ invalid: errors.branchId }" v-model="form.branchId" :disabled="!iAmHq" @change="clearError('branchId')">
          <option value="" disabled>请选择</option>
          <option v-for="b in branchOptions" :key="b.id" :value="b.id">{{ b.name }}</option>
          <option v-if="iAmHq && (adminOn || form.branchId === 0)" :value="0">总部</option>
        </select>
        <span v-if="errors.branchId" class="field-error">{{ errors.branchId }}</span>
        <span v-else class="field-hint">{{ branchHint }}</span>
      </label>
      <div class="field span-2">
        <span class="field-label">管理员权限</span>
        <div class="accounts-enable-row">
          <button type="button" class="btn btn-secondary switch-btn" role="switch" :aria-checked="adminOn ? 'true' : 'false'"
            :disabled="adminLocked" @click="form.isAdmin = !form.isAdmin; serverError = ''">
            <span class="switch" :class="{ on: adminOn }"></span>{{ adminOn ? '已开启' : '未开启' }}
          </button>
          <span class="field-hint">{{ form.role === 'Admin' ? '管理员岗位自带管理员权限' : (isSelf ? '不能取消自己的管理员权限' : '开启后可登录电脑后台、管理账号、审批注册，并拥有售后主管的全部操作权限') }}</span>
        </div>
      </div>
      <div class="field span-2">
        <span class="field-label">注册审批权限</span>
        <div class="accounts-enable-row">
          <button type="button" class="btn btn-secondary switch-btn" role="switch" :aria-checked="form.canApprove ? 'true' : 'false'"
            @click="form.canApprove = !form.canApprove; serverError = ''">
            <span class="switch" :class="{ on: form.canApprove }"></span>{{ form.canApprove ? '已开启' : '未开启' }}
          </button>
          <span class="field-hint">开启后可在小程序里审批注册申请，并在有新申请时收到微信提醒。管理员不开也能审批，只是不收提醒</span>
        </div>
      </div>
      <div v-if="isEdit" class="field span-2">
        <span class="field-label">账号状态</span>
        <div class="accounts-enable-row">
          <button type="button" class="btn btn-secondary switch-btn" role="switch" :aria-checked="form.enabled ? 'true' : 'false'"
            :disabled="isSelf" @click="form.enabled = !form.enabled; serverError = ''">
            <span class="switch" :class="{ on: form.enabled }"></span>{{ form.enabled ? '启用' : '停用' }}
          </button>
          <span class="field-hint">{{ isSelf ? '不能停用自己的账号' : '停用后该员工无法登录小程序和电脑后台' }}</span>
        </div>
      </div>
      <label v-if="!isEdit" class="field span-2">
        <span class="field-label">初始密码</span>
        <input class="input" :class="{ invalid: errors.password }" type="password" v-model="form.password" maxlength="64"
          autocomplete="new-password" placeholder="至少 8 位，包含字母和数字；可留空，之后再设置" @input="clearError('password')">
        <span v-if="errors.password" class="field-error">{{ errors.password }}</span>
        <span v-else class="field-hint">员工用手机号 + 密码登录小程序。没有密码的账号无法登录。</span>
      </label>
      <div v-if="serverError" class="span-2 field-error" role="alert">{{ serverError }}</div>
      <button type="submit" hidden></button>
    </form>
    <template #footer>
      <button type="button" class="btn btn-secondary" @click="$emit('close')">取消</button>
      <button type="button" class="btn btn-primary" :disabled="saving" @click="submit">{{ saving ? '保存中…' : (isEdit ? '保存' : '新增') }}</button>
    </template>
  </Modal>`,
};

// ---------------------------------------------------------------- 设置密码弹窗

const AccountsPasswordModal = {
  name: 'AccountsPasswordModal',
  props: { employee: { type: Object, required: true } },
  emits: ['close', 'saved'],
  data() { return { password: '', confirmPassword: '', error: '', saving: false }; },
  methods: {
    roleLabel(r) { return ROLE[r] ? ROLE[r].label : (r || ''); },
    async submit() {
      if (this.saving) return;
      const err = passwordError(this.password);
      if (err) { this.error = err; return; }
      if (this.password !== this.confirmPassword) { this.error = '两次输入的密码不一致'; return; }
      this.saving = true;
      this.error = '';
      try {
        const saved = await api.admin.setPassword(this.employee.id, this.password);
        toast(this.employee.hasPassword ? '密码已重置' : '密码已设置', 'success');
        this.$emit('saved', saved);
      } catch (e) {
        if (e && e.code === 40100) return;
        this.error = (e && e.message) || '设置失败';
      } finally {
        this.saving = false;
      }
    },
  },
  template: `<Modal :title="employee.hasPassword ? '重置登录密码' : '设置登录密码'" :width="420" persistent @close="$emit('close')">
    <form class="form-stack" novalidate @submit.prevent="submit">
      <div class="accounts-pwd-who">
        <Avatar :user="employee" :size="32" />
        <div class="accounts-pwd-who-text">
          <div class="accounts-name">{{ employee.name }}</div>
          <div class="cell-sub num">{{ employee.phone }} · {{ employee.roleName || roleLabel(employee.role) }}</div>
        </div>
      </div>
      <p class="field-hint accounts-pwd-tip">员工用手机号 + 此密码登录小程序；售后主管还可以用它登录电脑后台。{{ employee.hasPassword ? '重置后原密码立即失效。' : '' }}</p>
      <input type="text" :value="employee.phone" autocomplete="username" hidden>
      <label class="field"><span class="field-label">新密码<span class="req">*</span></span>
        <input class="input" type="password" v-model="password" autocomplete="new-password" placeholder="至少 8 位，包含字母和数字"
          @input="error = ''"></label>
      <label class="field"><span class="field-label">确认密码<span class="req">*</span></span>
        <input class="input" type="password" v-model="confirmPassword" autocomplete="new-password" placeholder="再次输入密码"
          @input="error = ''"></label>
      <div v-if="error" class="field-error" role="alert">{{ error }}</div>
      <button type="submit" hidden></button>
    </form>
    <template #footer>
      <button type="button" class="btn btn-secondary" @click="$emit('close')">取消</button>
      <button type="button" class="btn btn-primary" :disabled="saving" @click="submit">{{ saving ? '保存中…' : '确定' }}</button>
    </template>
  </Modal>`,
};

// ---------------------------------------------------------------- 销售转接弹窗（v2.23）

const AccountsHandoverModal = {
  name: 'AccountsHandoverModal',
  props: { employee: { type: Object, required: true }, self: { type: Boolean, default: false } },
  emits: ['close', 'done'],
  data() {
    return { loading: true, info: null, toId: null, parts: { openOrders: true, closedOrders: true, customers: true, charges: true }, disable: false, error: '', saving: false, result: null, confirming: false };
  },
  watch: {
    toId() { this.confirming = false; },
    disable() { this.confirming = false; },
    parts: { deep: true, handler() { this.confirming = false; } },
  },
  computed: {
    toName() { const c = this.info && this.info.candidates.find(x => x.sales.id === this.toId); return c ? c.sales.name : ''; },
    rows() {
      const f = (this.info && this.info.from) || {};
      return [
        { key: 'openOrders', label: '进行中的工单', n: f.openOrders || 0 },
        { key: 'closedOrders', label: '已结束的工单', n: f.closedOrders || 0 },
        { key: 'customers', label: '客户', n: f.customers || 0 },
        { key: 'charges', label: '待报价的收费', n: f.charges || 0 },
      ];
    },
    ready() { return !!this.toId && (this.disable || this.rows.some(r => r.n > 0 && this.parts[r.key])); },
  },
  async created() {
    try {
      this.info = await api.admin.handoverInfo(this.employee.id);
    } catch (e) {
      if (e && e.code === 40100) return;
      this.error = (e && e.message) || '加载失败';
    } finally {
      this.loading = false;
    }
  },
  methods: {
    line(o) {
      const a = [];
      if (o.openOrders) a.push(`${o.openOrders} 张进行中`);
      if (o.customers) a.push(`${o.customers} 个客户`);
      return a.length ? a.join(' · ') : '名下还没有工单';
    },
    async submit() {
      if (this.saving || !this.ready) return;
      // 两层弹窗叠不上来，所以在这个弹窗里点两次：第一次只是亮出确认的话
      if (!this.confirming) { this.confirming = true; return; }
      this.saving = true;
      this.error = '';
      try {
        const p = this.parts;
        const on = k => !!p[k] && this.rows.find(r => r.key === k).n > 0;
        this.result = await api.admin.handover(this.employee.id, {
          toId: this.toId, openOrders: on('openOrders'), closedOrders: on('closedOrders'), customers: on('customers'), charges: on('charges'), disable: this.disable,
        });
        toast('已转接', 'success');
        this.$emit('done', this.result);
      } catch (e) {
        if (e && e.code === 40100) return;
        this.error = (e && e.message) || '转接失败';
      } finally {
        this.saving = false;
      }
    },
  },
  template: `<Modal title="销售转接" :width="480" persistent @close="$emit('close')">
    <div class="form-stack">
      <div class="accounts-pwd-who">
        <Avatar :user="employee" :size="32" />
        <div class="accounts-pwd-who-text">
          <div class="accounts-name">{{ employee.name }}</div>
          <div class="cell-sub num">{{ employee.phone }}</div>
        </div>
      </div>
      <div v-if="loading" class="field-hint">加载中…</div>
      <template v-else-if="result">
        <p class="field-hint accounts-pwd-tip">已转给「{{ result.toName }}」：<span class="num">{{ result.orders }}</span> 张工单、<span class="num">{{ result.customers }}</span> 个客户、<span class="num">{{ result.charges }}</span> 笔待报价。{{ result.disabled ? '原账号已停用。' : '' }}对方已收到通知，每张工单的动态里都记了一条「转接」。</p>
      </template>
      <template v-else-if="info">
        <p class="field-hint accounts-pwd-tip">销售离职或换岗时用：把他名下的东西交给另一位销售，接手的人能看到并继续跟进，原来的人就看不到了。工单上的「建单人」不变。</p>
        <label class="field"><span class="field-label">转接给<span class="req">*</span></span>
          <select class="input" v-model="toId" @change="error = ''">
            <option :value="null" disabled>请选择销售</option>
            <option v-for="c in info.candidates" :key="c.sales.id" :value="c.sales.id">{{ c.sales.name }}（{{ line(c) }}）</option>
          </select></label>
        <div class="field"><span class="field-label">转接哪些</span>
          <label v-for="r in rows" :key="r.key" class="accounts-ho-ck" :class="{ 'is-off': !r.n }">
            <input type="checkbox" v-model="parts[r.key]" :disabled="!r.n"> {{ r.label }} <span class="num accounts-ho-n">{{ r.n }}</span>
          </label>
        </div>
        <label v-if="!self" class="accounts-ho-ck"><input type="checkbox" v-model="disable"> 转完之后停用「{{ employee.name }}」的账号（离职时勾上）</label>
        <div v-if="confirming" class="accounts-ho-sure" role="alert">确定把「{{ employee.name }}」名下勾选的内容转给「{{ toName }}」{{ disable ? '，并停用原账号' : '' }}吗？转了之后不能一键撤回。</div>
      </template>
      <div v-if="error" class="field-error" role="alert">{{ error }}</div>
    </div>
    <template #footer>
      <button type="button" class="btn btn-secondary" @click="$emit('close')">{{ result ? '关闭' : '取消' }}</button>
      <button v-if="!result" type="button" class="btn btn-primary" :disabled="saving || !ready" @click="submit">{{ saving ? '转接中…' : (confirming ? '确定，转接' : '确认转接') }}</button>
    </template>
  </Modal>`,
};

// ---------------------------------------------------------------- 注册审批：通过 / 驳回弹窗

const RegistrationApproveModal = {
  name: 'RegistrationApproveModal',
  props: { item: { type: Object, required: true }, branches: { type: Array, default: () => [] } },
  emits: ['close', 'done'],
  data() {
    const want = this.item.branchId;
    return {
      form: { name: this.item.name || '', role: '', department: '', isAdmin: false,
        branchId: want != null && this.branches.some(b => b.id === want) ? want : (this.branches.length === 1 ? this.branches[0].id : '') },
      departments: DEPARTMENTS,
      posHint: POS_HINT,
      error: '',
      saving: false,
      roleOptions: ROLE_KEYS.map(k => ({ value: k, label: ROLE[k].label })),
    };
  },
  computed: {
    iAmHq() { return !(store.user && store.user.branchId != null); },
    hqFixed() { return HQ_POS.includes(this.form.role); },
    /** 总部审批、选的又是普通岗位时才要选分公司；分公司的审批人批的人固定进他自己的分公司 */
    needBranch() { return this.iAmHq && this.branches.length > 0 && !!this.form.role && !this.hqFixed; },
  },
  methods: {
    defaultDept(role) { return DEFAULT_DEPT[role] || ''; },
    async submit() {
      if (this.saving) return;
      const name = this.form.name.trim();
      if (!name) { this.error = '请填写姓名'; return; }
      if (!this.form.role) { this.error = '请选择角色'; return; }
      if (!this.form.department) { this.error = '请选择部门'; return; }
      if (this.needBranch && this.form.branchId === '') { this.error = '请选择所属分公司'; return; }
      this.saving = true;
      this.error = '';
      try {
        const body = { position: this.form.role, name, department: this.form.department, isAdmin: this.form.role === 'Admin' || this.form.isAdmin };
        if (this.needBranch) body.branchId = this.form.branchId;
        const dto = await api.admin.approveRegistration(this.item.id, body);
        toast(`已通过，「${name}」现在可以登录了`, 'success');
        this.$emit('done', dto);
      } catch (e) {
        if (e && e.code === 40100) return;
        this.error = (e && e.message) || '操作失败';
      } finally {
        this.saving = false;
      }
    },
  },
  template: `<Modal title="通过注册申请" :width="460" persistent @close="$emit('close')">
    <form class="form-stack" novalidate @submit.prevent="submit">
      <p class="field-hint accounts-pwd-tip">手机号 <span class="num">{{ item.phone }}</span>。通过后对方即可用注册时填的密码登录小程序。请确认是本公司员工。</p>
      <label class="field"><span class="field-label">姓名<span class="req">*</span></span>
        <input class="input" v-model="form.name" maxlength="20" autocomplete="off" @input="error = ''"></label>
      <label class="field"><span class="field-label">角色<span class="req">*</span></span>
        <select class="select" v-model="form.role" @change="error = ''; form.department = form.department || defaultDept(form.role)">
          <option value="" disabled>请选择</option>
          <option v-for="o in roleOptions" :key="o.value" :value="o.value">{{ o.label }}</option>
        </select>
        <span v-if="posHint[form.role]" class="field-hint" :class="{ 'text-warn': form.role === 'Admin' }">{{ posHint[form.role] }}</span>
      </label>
      <label class="field"><span class="field-label">部门<span class="req">*</span></span>
        <select class="select" v-model="form.department" @change="error = ''">
          <option value="" disabled>请选择</option>
          <option v-for="d in departments" :key="d" :value="d">{{ d }}</option>
        </select></label>
      <label v-if="needBranch" class="field"><span class="field-label">所属分公司<span class="req">*</span></span>
        <select class="select" v-model="form.branchId" @change="error = ''">
          <option value="" disabled>请选择</option>
          <option v-for="b in branches" :key="b.id" :value="b.id">{{ b.name }}</option>
        </select>
        <span class="field-hint">{{ item.branchName ? '申请人自己选的是「' + item.branchName + '」' : '申请人没有选分公司' }}</span>
      </label>
      <p v-else-if="branches.length && form.role && hqFixed" class="field-hint">这个岗位属于总部，能看到所有分公司。</p>
      <p v-else-if="!iAmHq && branches.length" class="field-hint">通过后归到你所在的分公司「{{ branches[0].name }}」。</p>
      <label v-if="form.role && form.role !== 'Admin' && form.role !== 'GeneralManager' && form.role !== 'Assistant'" class="accounts-admin-check">
        <input type="checkbox" v-model="form.isAdmin"> 同时给管理员权限（可登录电脑后台、管理账号）
      </label>
      <div v-if="error" class="field-error" role="alert">{{ error }}</div>
      <button type="submit" hidden></button>
    </form>
    <template #footer>
      <button type="button" class="btn btn-secondary" @click="$emit('close')">取消</button>
      <button type="button" class="btn btn-primary" :disabled="saving" @click="submit">{{ saving ? '处理中…' : '通过' }}</button>
    </template>
  </Modal>`,
};

const RegistrationRejectModal = {
  name: 'RegistrationRejectModal',
  props: { item: { type: Object, required: true } },
  emits: ['close', 'done'],
  data() { return { reason: '', error: '', saving: false }; },
  methods: {
    async submit() {
      if (this.saving) return;
      const reason = this.reason.trim();
      if (!reason) { this.error = '请填写驳回原因'; return; }
      this.saving = true;
      this.error = '';
      try {
        const dto = await api.admin.rejectRegistration(this.item.id, reason);
        toast('已驳回', 'success');
        this.$emit('done', dto);
      } catch (e) {
        if (e && e.code === 40100) return;
        this.error = (e && e.message) || '操作失败';
      } finally {
        this.saving = false;
      }
    },
  },
  template: `<Modal title="驳回注册申请" :width="440" persistent @close="$emit('close')">
    <form class="form-stack" novalidate @submit.prevent="submit">
      <p class="field-hint accounts-pwd-tip">「{{ item.name }}」<span class="num">{{ item.phone }}</span>。对方登录时会看到驳回原因，可以修改后重新提交。</p>
      <label class="field"><span class="field-label">驳回原因<span class="req">*</span></span>
        <input class="input" v-model="reason" maxlength="100" placeholder="如：请填写真实姓名" autocomplete="off" @input="error = ''"></label>
      <div v-if="error" class="field-error" role="alert">{{ error }}</div>
      <button type="submit" hidden></button>
    </form>
    <template #footer>
      <button type="button" class="btn btn-secondary" @click="$emit('close')">取消</button>
      <button type="button" class="btn btn-danger" :disabled="saving" @click="submit">{{ saving ? '处理中…' : '驳回' }}</button>
    </template>
  </Modal>`,
};

// ---------------------------------------------------------------- 页面

export default {
  name: 'AccountsView',
  components: { AccountsEditModal, AccountsPasswordModal, AccountsHandoverModal, RegistrationApproveModal, RegistrationRejectModal },
  data() {
    return {
      route,
      store,
      items: [],
      loading: false,
      loaded: false,
      error: '',
      keyword: '',
      role: '',
      branches: [],        // v2.27 可选的分公司（启用的；分公司的管理员只有自己那一个）
      branch: '',          // 按分公司筛：'' 全部 / 'hq' 总部 / 'none' 还没归分公司 / 分公司 id
      editing: null,      // null = 关闭；{ employee: null } = 新增；{ employee } = 编辑
      pwdTarget: null,
      handoverTarget: null, // v2.23 销售转接
      busyId: null,
      roleTabs: ROLE_TABS,
      regs: [],            // 注册申请（待审批 + 最近处理）
      showHandled: false,
      approving: null,
      rejecting: null,
    };
  },
  computed: {
    kw() { return this.keyword.trim().toLowerCase(); },
    /** 按关键字过滤后的列表（tab 数量也基于此） */
    iAmHq() { return !(store.user && store.user.branchId != null); },
    /** 有没有分公司这回事（一个都没建时整页和以前一样） */
    hasBranches() { return this.branches.length > 0 || this.items.some(e => e.branchId != null); },
    /** 普通岗位、不带管理员权限，却还没归到任何分公司的人（他们现在能看到所有分公司） */
    unassigned() { return this.hasBranches ? this.items.filter(e => this.isUnassigned(e)) : []; },
    branchFilters() {
      const list = [{ key: '', label: '全部分公司' }].concat(this.branches.map(b => ({ key: String(b.id), label: b.name })));
      // 已停用的分公司里要是还有人，也给个筛选项
      this.items.forEach(e => {
        if (e.branchId != null && !list.some(x => x.key === String(e.branchId))) list.push({ key: String(e.branchId), label: (e.branchName || '分公司') + '（已停用）' });
      });
      list.push({ key: 'hq', label: '总部' });
      if (this.unassigned.length) list.push({ key: 'none', label: '还没归分公司（' + this.unassigned.length + '）' });
      return list;
    },
    inBranch() {
      const b = this.branch;
      if (!b || !this.hasBranches) return this.items;
      if (b === 'none') return this.unassigned;
      if (b === 'hq') return this.items.filter(e => e.branchId == null && !this.isUnassigned(e));
      return this.items.filter(e => String(e.branchId) === b);
    },
    searched() {
      const kw = this.kw;
      if (!kw) return this.inBranch;
      const digits = kw.replace(/\s+/g, '');
      return this.inBranch.filter(e => (e.name || '').toLowerCase().includes(kw) || (e.phone || '').includes(digits));
    },
    counts() {
      const c = { '': this.searched.length };
      ROLE_KEYS.forEach(k => { c[k] = 0; });
      this.searched.forEach(e => { const k = e.position || e.role; if (c[k] != null) c[k]++; });
      return c;
    },
    /** 与后端一致：按角色（工程师 → 销售 → 主管）再按 id 排序，新增的行也落在对应位置 */
    rows() {
      const list = this.role ? this.searched.filter(e => (e.position || e.role) === this.role) : this.searched.slice();
      const rank = (r) => { const i = ROLE_KEYS.indexOf(r); return i < 0 ? ROLE_KEYS.length : i; };
      return list.sort((a, b) => rank(a.position || a.role) - rank(b.position || b.role) || a.id - b.id);
    },
    summary() {
      const all = this.items;
      const bound = all.filter(e => e.bound).length;
      const disabled = all.filter(e => e.enabled === false).length;
      let s = `共 ${all.length} 人 · 已绑定微信 ${bound} 人`;
      if (disabled) s += ` · 停用 ${disabled} 人`;
      return s;
    },
    meId() { return store.user ? store.user.id : null; },
    pendingRegs() { return this.regs.filter(x => x.status === 'Pending'); },
    handledRegs() { return this.regs.filter(x => x.status !== 'Pending'); },
  },
  watch: {
    'route.query': {
      handler(q) {
        const r = q && q.role;
        this.role = ROLE_KEYS.includes(r) ? r : '';
        const k = (q && q.keyword) || '';
        if (k !== this.keyword.trim()) this.keyword = k;
        this.branch = (q && q.branch) || '';
      },
      deep: true,
      immediate: true,
    },
  },
  created() { this.load(); },
  methods: {
    async load() {
      this.loading = true;
      this.error = '';
      try {
        const [list, regs, branches] = await Promise.all([api.admin.employees(), api.admin.registrations().catch(() => null),
          api.admin.branchOptions().catch(() => null)]);
        this.items = Array.isArray(list) ? list : [];
        if (Array.isArray(branches)) this.branches = branches;
        if (regs) {
          this.regs = Array.isArray(regs.items) ? regs.items : [];
          store.counts.registrations = regs.pendingCount ?? this.pendingRegs.length;
        }
        this.loaded = true;
      } catch (err) {
        this.error = (err && err.message) || '加载失败';
        if (err && err.code !== 40100 && this.loaded) toastError(err);
      } finally {
        this.loading = false;
      }
    },
    regTime(s) { return fmtMDHM(s); },
    /** 通过 / 驳回之后：关弹窗，重新拉两个列表（通过会多出一个员工） */
    onRegDone() {
      this.approving = null;
      this.rejecting = null;
      this.load();
      refreshCounts();
    },
    setRole(key) { updateQuery({ role: key }); },
    setBranch(key) { updateQuery({ branch: key }); },
    isUnassigned(e) { return e.branchId == null && !e.isAdmin && !HQ_POS.includes(e.position || e.role); },
    /** 新增账号时默认放进当前筛着的那个分公司 */
    defaultBranch() { const n = Number(this.branch); return Number.isInteger(n) && n > 0 && this.branches.some(b => b.id === n) ? n : null; },
    onSearch(v) { updateQuery({ keyword: (v || '').trim() }); },
    roleLabel(e) { return e.roleName || POS[e.position] || POS[e.role] || e.role; },
    isSelf(e) { return this.meId != null && e.id === this.meId; },
    /** 用接口返回的 EmployeeDto 替换/插入本地行 */
    upsert(dto) {
      if (!dto || dto.id == null) { this.load(); return; }
      const i = this.items.findIndex(x => x.id === dto.id);
      if (i >= 0) this.items.splice(i, 1, { ...this.items[i], ...dto });
      else this.items.push(dto);
    },
    openCreate() { this.editing = { employee: null }; },
    openEdit(e) { this.editing = { employee: { ...e } }; },
    onSaved(dto) {
      const wasCreate = !this.editing || !this.editing.employee;
      this.editing = null;
      this.upsert(dto);
      if (wasCreate && dto && this.role && (dto.position || dto.role) !== this.role) updateQuery({ role: '' });
      if (dto && this.isSelf(dto)) store.user = { ...store.user, name: dto.name, phone: dto.phone, department: dto.department };
    },
    openPassword(e) { this.pwdTarget = { ...e }; },
    isSales(e) { const k = e.position || e.role; return k === 'Sales' || k === 'SalesManager'; },
    onHandoverDone() { this.load(); },
    onPasswordSaved(dto) {
      const id = this.pwdTarget && this.pwdTarget.id;
      this.pwdTarget = null;
      if (dto && dto.id != null) this.upsert(dto);
      else { const row = this.items.find(x => x.id === id); if (row) row.hasPassword = true; }
    },
    async unbind(e) {
      const ok = await confirm('解绑微信', `确定解绑「${e.name}」的微信？解绑后该员工需重新登录，重新登录前收不到工单提醒。`, { okText: '解绑', danger: true });
      if (!ok) return;
      this.busyId = e.id;
      try {
        const dto = await api.admin.unbind(e.id);
        if (dto && dto.id != null) this.upsert(dto);
        else e.bound = false;
        toast('已解绑微信', 'success');
      } catch (err) {
        toastError(err);
      } finally {
        this.busyId = null;
      }
    },
    async toggleEnabled(e) {
      const enable = e.enabled === false;
      if (!enable) {
        const ok = await confirm('停用账号', `确定停用「${e.name}」？停用后该员工将立即无法登录小程序和电脑后台，历史工单和打卡记录保留。`,
          { okText: '停用', danger: true });
        if (!ok) return;
      }
      this.busyId = e.id;
      try {
        const dto = await api.admin.updateEmployee(e.id, {
          name: e.name, phone: e.phone, position: e.position || e.role, isAdmin: !!e.isAdmin, canApprove: !!e.canApprove, department: e.department || '', enabled: enable,
          // 不带 branchId = 分公司不动
        });
        if (dto && dto.id != null) this.upsert(dto);
        else e.enabled = enable;
        toast(enable ? '已启用' : '已停用', 'success');
      } catch (err) {
        toastError(err);
      } finally {
        this.busyId = null;
      }
    },
  },
  template: `
  <PageHeader :crumbs="['账号管理', '员工账号']">
    <SearchBox v-model="keyword" placeholder="搜索姓名、手机号" @search="onSearch" />
    <button type="button" class="btn btn-primary" @click="openCreate"><Icon name="plus" :size="15" :stroke="2.2" />新增账号</button>
  </PageHeader>
  <div class="page">
    <div class="page-head">
      <div>
        <h1>账号管理</h1>
        <div class="page-sub">{{ loaded ? summary : '售后工程师、销售与售后主管的登录账号' }}</div>
      </div>
      <div class="page-actions">
        <button type="button" class="btn btn-ghost" :disabled="loading" @click="load"><Icon name="refresh" :size="15" />刷新</button>
      </div>
    </div>

    <section v-if="loaded && regs.length" class="card accounts-regs">
      <div class="accounts-regs-head">
        <div class="accounts-regs-title">注册申请<span v-if="pendingRegs.length" class="accounts-regs-count num">{{ pendingRegs.length }}</span></div>
        <div class="page-sub">员工在小程序里提交的注册，通过并分配角色后才能登录</div>
      </div>
      <table v-if="pendingRegs.length" class="data-table accounts-table">
        <colgroup><col style="width: 200px"><col style="width: 150px"><col><col style="width: 180px"></colgroup>
        <thead><tr><th>姓名</th><th>手机号</th><th>提交时间</th><th class="text-right">操作</th></tr></thead>
        <tbody>
          <tr v-for="x in pendingRegs" :key="x.id">
            <td><span class="accounts-name ellipsis">{{ x.name }}</span><span v-if="x.branchName" class="accounts-branch">想加入 {{ x.branchName }}</span></td>
            <td class="accounts-phone">{{ x.phone }}</td>
            <td class="accounts-phone">{{ regTime(x.submittedAt) }}</td>
            <td>
              <div class="accounts-actions">
                <button type="button" class="btn btn-primary btn-sm" @click="approving = x">通过</button>
                <button type="button" class="btn btn-ghost btn-sm accounts-danger" @click="rejecting = x">驳回</button>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
      <div v-else class="accounts-regs-empty">没有待审批的注册申请</div>
      <template v-if="handledRegs.length">
        <button type="button" class="btn btn-ghost btn-sm accounts-regs-toggle" @click="showHandled = !showHandled">
          {{ showHandled ? '收起已处理' : '查看已处理（' + handledRegs.length + '）' }}
        </button>
        <table v-if="showHandled" class="data-table accounts-table">
          <colgroup><col style="width: 200px"><col style="width: 150px"><col style="width: 100px"><col><col style="width: 200px"></colgroup>
          <thead><tr><th>姓名</th><th>手机号</th><th>结果</th><th>驳回原因</th><th>处理人 / 时间</th></tr></thead>
          <tbody>
            <tr v-for="x in handledRegs" :key="x.id">
              <td><span class="ellipsis">{{ x.name }}</span></td>
              <td class="accounts-phone">{{ x.phone }}</td>
              <td><Tag :tone="x.status === 'Approved' ? 'success' : 'neutral'">{{ x.statusText }}</Tag></td>
              <td><span class="ellipsis accounts-dept" :class="{ 'text-faint': !x.rejectReason }">{{ x.rejectReason || '—' }}</span></td>
              <td class="accounts-phone">{{ x.reviewedByName || '—' }} · {{ regTime(x.reviewedAt) }}</td>
            </tr>
          </tbody>
        </table>
      </template>
    </section>

    <p v-if="loaded && unassigned.length" class="branches-warn" role="alert"><Icon name="info" :size="14" />
      还有 {{ unassigned.length }} 个人没有归到任何分公司，他们现在能看到所有分公司的工单。
      <button type="button" class="btn-link" @click="setBranch('none')">把他们列出来</button>，逐个点「编辑」选一个分公司。</p>

    <section class="card">
      <div class="toolbar">
        <select v-if="hasBranches && iAmHq" class="select accounts-branch-filter" aria-label="按分公司筛选" :value="branch" @change="setBranch($event.target.value)">
          <option v-for="b in branchFilters" :key="b.key" :value="b.key">{{ b.label }}</option>
        </select>
        <div class="tabs" role="tablist" aria-label="按角色筛选">
          <button v-for="t in roleTabs" :key="t.key" type="button" class="tab" role="tab"
            :aria-selected="role === t.key ? 'true' : 'false'" @click="setRole(t.key)">
            {{ t.label }}<span class="tab-count">{{ loaded ? counts[t.key] : '' }}</span>
          </button>
        </div>
      </div>

      <Loading v-if="loading && !loaded" />
      <Empty v-else-if="error && !loaded" :text="error">
        <button type="button" class="btn btn-secondary btn-sm accounts-retry" @click="load">重试</button>
      </Empty>
      <template v-else>
        <table class="data-table accounts-table" :class="{ 'accounts-reloading': loading }">
          <colgroup>
            <col style="width: 160px"><col style="width: 120px"><col style="width: 150px"><col style="min-width: 90px">
            <col style="width: 90px"><col style="width: 100px"><col style="width: 80px"><col style="width: 260px">
          </colgroup>
          <thead>
            <tr>
              <th>姓名</th><th>手机号</th><th>角色</th><th>{{ hasBranches ? '部门 / 分公司' : '部门' }}</th>
              <th>微信绑定</th><th>登录密码</th><th>状态</th><th class="text-right">操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="e in rows" :key="e.id" :class="{ 'accounts-off': e.enabled === false }">
              <td>
                <div class="cell-user">
                  <Avatar :user="e" :size="28" />
                  <span class="accounts-name ellipsis">{{ e.name }}</span>
                  <Tag v-if="isSelf(e)" tone="neutral">我</Tag>
                </div>
              </td>
              <td class="accounts-phone">{{ e.phone }}</td>
              <td>{{ roleLabel(e) }}<Tag v-if="e.isAdmin && e.position !== 'Admin'" tone="neutral" class="accounts-admin-tag">管理员</Tag><Tag v-if="e.canApprove" tone="success" class="accounts-admin-tag">审批</Tag></td>
              <td>
                <span class="ellipsis accounts-dept" :class="{ 'text-faint': !e.department }">{{ e.department || '—' }}</span>
                <span v-if="hasBranches" class="accounts-branch" :class="{ 'accounts-branch-none': isUnassigned(e) }">{{ isUnassigned(e) ? '还没归分公司' : (e.branchName || '总部') }}</span>
              </td>
              <td>
                <Tag v-if="e.bound" tone="success">已绑定</Tag>
                <span v-else class="text-faint">未绑定</span>
              </td>
              <td>
                <span v-if="e.hasPassword" class="accounts-pwd-set"><Icon name="key" :size="13" />已设置</span>
                <span v-else class="text-faint">未设置</span>
              </td>
              <td>
                <span class="status"><span class="dot" :style="{ background: e.enabled === false ? '#D4D4D8' : '#2F7A4B' }"></span>{{ e.enabled === false ? '停用' : '启用' }}</span>
              </td>
              <td>
                <div class="accounts-actions">
                  <button type="button" class="btn btn-ghost btn-sm" :disabled="busyId === e.id" @click="openEdit(e)">编辑</button>
                  <button v-if="e.bound" type="button" class="btn btn-ghost btn-sm" :disabled="busyId === e.id" @click="unbind(e)">解绑微信</button>
                  <button type="button" class="btn btn-ghost btn-sm" :disabled="busyId === e.id" @click="openPassword(e)">{{ e.hasPassword ? '重置密码' : '设置密码' }}</button>
                  <button v-if="isSales(e)" type="button" class="btn btn-ghost btn-sm" :disabled="busyId === e.id" title="把他名下的工单、客户转给另一位销售" @click="handoverTarget = { ...e }">转接</button>
                  <button v-if="e.enabled === false" type="button" class="btn btn-ghost btn-sm" :disabled="busyId === e.id" @click="toggleEnabled(e)">启用</button>
                  <button v-else type="button" class="btn btn-ghost btn-sm accounts-danger" :disabled="busyId === e.id || isSelf(e)"
                    :title="isSelf(e) ? '不能停用自己的账号' : ''" @click="toggleEnabled(e)">停用</button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
        <Empty v-if="!rows.length" :text="kw ? '没有找到匹配的员工' : (role ? '该角色下还没有账号' : '还没有员工账号')">
          <button v-if="!kw" type="button" class="btn btn-secondary btn-sm accounts-retry" @click="openCreate"><Icon name="plus" :size="14" />新增账号</button>
        </Empty>
        <div v-if="rows.length" class="table-foot"><span>共 {{ rows.length }} 人</span></div>
      </template>
    </section>

    <p class="accounts-note"><Icon name="info" :size="14" />员工用手机号 + 密码登录小程序，登录后自动绑定微信用于接收工单提醒。忘记密码时在这里「重置密码」。</p>
  </div>

  <AccountsEditModal v-if="editing" :employee="editing.employee" :branches="branches" :default-branch="defaultBranch()" @close="editing = null" @saved="onSaved" />
  <RegistrationApproveModal v-if="approving" :item="approving" :branches="branches" @close="approving = null" @done="onRegDone" />
  <RegistrationRejectModal v-if="rejecting" :item="rejecting" @close="rejecting = null" @done="onRegDone" />
  <AccountsPasswordModal v-if="pwdTarget" :employee="pwdTarget" @close="pwdTarget = null" @saved="onPasswordSaved" />
  <AccountsHandoverModal v-if="handoverTarget" :employee="handoverTarget" :self="isSelf(handoverTarget)" @close="handoverTarget = null" @done="onHandoverDone" />`,
};
