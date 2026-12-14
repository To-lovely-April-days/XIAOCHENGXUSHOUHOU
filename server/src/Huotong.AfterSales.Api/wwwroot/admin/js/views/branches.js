// v2.27 分公司管理（#/branches）：只有总部的管理员看得到这一页。
// 建分公司、改名、停用 / 启用、删除（只有没用过的能删）。调人不在这里：到「账号管理」里改每个人的「所属分公司」。
// 数据：GET/POST /api/admin/branches、PUT/DELETE /api/admin/branches/{id}
import * as api from '../api.js';
import { navigate } from '../router.js';
import { toast, toastError, confirm } from '../ui.js';
import { fmtMDHM } from '../format.js';

const BranchNameModal = {
  name: 'BranchNameModal',
  props: { branch: { type: Object, default: null } },
  emits: ['close', 'saved'],
  data() { return { name: this.branch ? this.branch.name : '', error: '', saving: false }; },
  computed: { isEdit() { return !!this.branch; } },
  methods: {
    async submit() {
      if (this.saving) return;
      const name = this.name.trim();
      if (!name) { this.error = '请填写分公司名称'; return; }
      if (name.length > 20) { this.error = '分公司名称不能超过 20 个字'; return; }
      this.saving = true;
      this.error = '';
      try {
        const dto = this.isEdit ? await api.admin.updateBranch(this.branch.id, { name }) : await api.admin.createBranch(name);
        toast(this.isEdit ? '已改名' : `已新建「${name}」`, 'success');
        this.$emit('saved', dto);
      } catch (e) {
        if (e && e.code === 40100) return;
        this.error = (e && e.message) || '保存失败';
      } finally {
        this.saving = false;
      }
    },
  },
  template: `<Modal :title="isEdit ? '分公司改名' : '新建分公司'" :width="420" persistent @close="$emit('close')">
    <form class="form-stack" novalidate @submit.prevent="submit">
      <label class="field"><span class="field-label">分公司名称<span class="req">*</span></span>
        <input class="input" v-model="name" maxlength="20" autocomplete="off" placeholder="例如：苏州分公司" @input="error = ''"></label>
      <p v-if="!isEdit" class="field-hint">建好之后到「账号管理」里把人放进来：每个分公司要有自己的售后主管、销售主管、销售和售后工程师。</p>
      <p v-else class="field-hint">只改名字，里面的人、工单、客户都不动。</p>
      <div v-if="error" class="field-error" role="alert">{{ error }}</div>
      <button type="submit" hidden></button>
    </form>
    <template #footer>
      <button type="button" class="btn btn-secondary" @click="$emit('close')">取消</button>
      <button type="button" class="btn btn-primary" :disabled="saving" @click="submit">{{ saving ? '保存中…' : (isEdit ? '保存' : '新建') }}</button>
    </template>
  </Modal>`,
};

export default {
  name: 'BranchesView',
  components: { BranchNameModal },
  data() {
    return { data: null, loading: false, error: '', editing: null, busyId: null };
  },
  computed: {
    items() { return (this.data && this.data.items) || []; },
    summary() {
      if (!this.data) return '总部下面的各个分公司';
      const on = this.items.filter(b => b.enabled).length;
      let s = `共 ${this.items.length} 个分公司`;
      if (on !== this.items.length) s += `（启用 ${on} 个）`;
      s += ` · 总部 ${this.data.headquartersPeople} 人`;
      return s;
    },
  },
  created() { this.load(); },
  methods: {
    async load() {
      this.loading = true;
      this.error = '';
      try {
        this.data = await api.admin.branches();
      } catch (e) {
        this.error = (e && e.message) || '加载失败';
      } finally {
        this.loading = false;
      }
    },
    time(s) { return fmtMDHM(s); },
    /** 缺哪个主管：派单 / 验收要售后主管，收费审核要销售主管 */
    missing(b) {
      if (!b.enabled || !b.people) return '';
      const m = [];
      if (!b.hasSupervisor) m.push('售后主管');
      if (!b.hasSalesManager) m.push('销售主管');
      return m.length ? '还没有' + m.join('、') : '';
    },
    onSaved() { this.editing = null; this.load(); },
    people(b) { navigate('/accounts', { branch: b.id }); },
    async toggle(b) {
      if (b.enabled) {
        const ok = await confirm('停用分公司', `确定停用「${b.name}」？停用后不能再往里加人、建单；已有的工单和客户照常保留、照常能查。`, { okText: '停用', danger: true });
        if (!ok) return;
      }
      this.busyId = b.id;
      try {
        await api.admin.updateBranch(b.id, { enabled: !b.enabled });
        toast(b.enabled ? '已停用' : '已启用', 'success');
        await this.load();
      } catch (e) { toastError(e); } finally { this.busyId = null; }
    },
    async remove(b) {
      const ok = await confirm('删除分公司', `确定删除「${b.name}」？只有里面没有人、没有工单、没有客户的分公司才能删。`, { okText: '删除', danger: true });
      if (!ok) return;
      this.busyId = b.id;
      try {
        await api.admin.deleteBranch(b.id);
        toast('已删除', 'success');
        await this.load();
      } catch (e) { toastError(e); } finally { this.busyId = null; }
    },
  },
  template: `
  <PageHeader :crumbs="['分公司', '分公司管理']">
    <button type="button" class="btn btn-primary" @click="editing = { branch: null }"><Icon name="plus" :size="15" :stroke="2.2" />新建分公司</button>
  </PageHeader>
  <div class="page">
    <div class="page-head">
      <div>
        <h1>分公司</h1>
        <div class="page-sub">{{ summary }}</div>
      </div>
      <div class="page-actions">
        <button type="button" class="btn btn-ghost" :disabled="loading" @click="load"><Icon name="refresh" :size="15" />刷新</button>
      </div>
    </div>

    <p v-if="data && data.unassigned" class="branches-warn" role="alert"><Icon name="info" :size="14" />
      还有 {{ data.unassigned }} 个人没有归到任何分公司，他们现在能看到所有分公司的工单。请到
      <button type="button" class="btn-link" @click="people({ id: 'none' })">账号管理</button> 里给他们选一个分公司。</p>

    <section class="card">
      <Loading v-if="loading && !data" />
      <Empty v-else-if="error && !data" :text="error">
        <button type="button" class="btn btn-secondary btn-sm accounts-retry" @click="load">重试</button>
      </Empty>
      <template v-else>
        <table class="data-table accounts-table" :class="{ 'accounts-reloading': loading }">
          <colgroup>
            <col style="width: 200px"><col><col style="width: 130px"><col style="width: 90px"><col style="width: 80px"><col style="width: 250px">
          </colgroup>
          <thead><tr><th>分公司</th><th>人员</th><th>工单</th><th>客户</th><th>状态</th><th class="text-right">操作</th></tr></thead>
          <tbody>
            <tr v-for="b in items" :key="b.id" :class="{ 'accounts-off': !b.enabled }">
              <td><span class="accounts-name ellipsis">{{ b.name }}</span></td>
              <td>
                <div v-if="b.people">{{ b.peopleText }}</div>
                <div v-else class="text-faint">还没有人</div>
                <div v-if="missing(b)" class="branches-missing">{{ missing(b) }}</div>
              </td>
              <td class="num">{{ b.totalOrders }}<span v-if="b.openOrders" class="text-faint">（未结 {{ b.openOrders }}）</span></td>
              <td class="num">{{ b.customers }}</td>
              <td><span class="status"><span class="dot" :style="{ background: b.enabled ? '#2F7A4B' : '#D4D4D8' }"></span>{{ b.enabled ? '启用' : '停用' }}</span></td>
              <td>
                <div class="accounts-actions">
                  <button type="button" class="btn btn-ghost btn-sm" :disabled="busyId === b.id" @click="people(b)">看人员</button>
                  <button type="button" class="btn btn-ghost btn-sm" :disabled="busyId === b.id" @click="editing = { branch: b }">改名</button>
                  <button v-if="!b.enabled" type="button" class="btn btn-ghost btn-sm" :disabled="busyId === b.id" @click="toggle(b)">启用</button>
                  <button v-else type="button" class="btn btn-ghost btn-sm accounts-danger" :disabled="busyId === b.id" @click="toggle(b)">停用</button>
                  <button v-if="!b.people && !b.totalOrders && !b.customers" type="button" class="btn btn-ghost btn-sm accounts-danger"
                    :disabled="busyId === b.id" @click="remove(b)">删除</button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
        <Empty v-if="!items.length" text="还没有分公司。现在所有人都在一起，谁都能看到全部工单">
          <button type="button" class="btn btn-secondary btn-sm accounts-retry" @click="editing = { branch: null }"><Icon name="plus" :size="14" />新建分公司</button>
        </Empty>
      </template>
    </section>

    <div class="accounts-note branches-rules">
      <Icon name="info" :size="14" />
      <div>
        <div>每个分公司只看得到自己的工单和客户；工单归建单人所在的分公司。</div>
        <div>可以把工单派给别的分公司的工程师，或请他来协助：他能照常干活，他的主管只能看这张单、不能操作，验收还是工单所在分公司的主管来做。</div>
        <div>管理员、总经理、总经理助理属于总部，能看到所有分公司。</div>
      </div>
    </div>
  </div>

  <BranchNameModal v-if="editing" :branch="editing.branch" @close="editing = null" @saved="onSaved" />`,
};
