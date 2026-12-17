<script setup lang="ts">
import { useRouter } from 'vue-router'
import Icon from '@/components/Icon.vue'
import ThemeToggle from '@/components/ThemeToggle.vue'
import { useAdmin } from '@/stores/admin'
import { CAMPUS } from '../../../shared/campus'

const admin = useAdmin()
const router = useRouter()
const nav = [
  { to: '/admin', label: 'Live tracker', icon: 'radar' },
  { to: '/admin/new', label: 'New alert', icon: 'plus' },
  { to: '/admin/history', label: 'History', icon: 'history' }
] as const

function logout() {
  admin.logout()
  router.push('/admin/login')
}
</script>

<template>
  <div class="shell">
    <aside class="side mirror">
      <div class="brand">
        <div class="spread">
          <strong><span class="mk" aria-hidden="true">✳</span>SafeCampus</strong>
          <ThemeToggle />
        </div>
        <span class="eyebrow">Control room · {{ CAMPUS.name }}</span>
      </div>
      <nav aria-label="Control room">
        <RouterLink v-for="n in nav" :key="n.to" :to="n.to" class="nav" exact-active-class="nav--on">
          <Icon :name="n.icon" size="18" /> <span>{{ n.label }}</span>
        </RouterLink>
      </nav>
      <div class="bottom">
        <RouterLink to="/" class="nav"><Icon name="arrow" size="18" /> <span>Student app</span></RouterLink>
        <button class="nav" @click="logout"><Icon name="logout" size="18" /> <span>Sign out</span></button>
      </div>
    </aside>
    <main class="content"><RouterView /></main>
  </div>
</template>

<style scoped>
.shell {
  display: grid;
  grid-template-columns: 240px 1fr;
  min-height: 100vh;
  gap: 18px;
  padding: 18px;
}
.side {
  position: sticky;
  top: 18px;
  height: calc(100vh - 36px);
  display: flex;
  flex-direction: column;
  padding: 22px 14px;
  gap: 26px;
}
.brand {
  padding: 0 8px;
}
.brand strong {
  display: block;
  font: 700 22px/1 var(--display);
  font-stretch: 85%;
  text-transform: uppercase;
  margin-bottom: 8px;
}
.brand :deep(.toggle) {
  width: 34px;
  height: 34px;
}
.brand strong {
  font-size: 19px;
  white-space: nowrap;
}
.mk {
  color: var(--accent);
  margin-right: 6px;
}
.brand {
  padding-bottom: 16px;
  border-bottom: 1.5px solid var(--rule);
}
nav,
.bottom {
  display: grid;
  gap: 4px;
}
.bottom {
  margin-top: auto;
}
.nav {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 11px 12px;
  border-radius: 999px;
  text-decoration: none;
  color: var(--text);
  text-transform: uppercase;
  font-size: 12px;
  letter-spacing: 0.06em;
  background: none;
  border: 0;
  cursor: pointer;
  font-weight: 500;
  text-align: left;
}
.nav:hover {
  background: var(--paper-2);
}
.nav--on {
  color: var(--text);
  font-weight: 700;
  background: var(--ink);
  color: var(--paper);
}
.nav--on:hover {
  background: var(--ink);
}
.content {
  min-width: 0;
}
@media (max-width: 860px) {
  .shell {
    grid-template-columns: 1fr;
    padding: 12px;
  }
  .side {
    position: static;
    height: auto;
    flex-direction: row;
    flex-wrap: wrap;
    align-items: center;
    padding: 12px;
    gap: 8px;
  }
  .brand {
    flex: 1 0 100%;
  }
  nav,
  .bottom {
    display: flex;
    flex-wrap: wrap;
    margin: 0;
  }
  .nav span {
    font-size: 13px;
  }
}
</style>
