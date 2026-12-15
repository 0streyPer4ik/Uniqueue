<template>
  <el-button-group id="menu-btns" size="large">
    <el-button type="success" @click="goHome" title="Главная" aria-label="Главная">
      <el-icon><House /></el-icon>
    </el-button>
    <el-button v-if="profileStore.isLoggedIn" @click="showProfile" type="danger">
      <el-icon>
        <User />
      </el-icon>
      {{ profileStore.fio }}{{ profileStore.hasRoleAdmin ? ", Администратор" : profileStore.hasRoleTeacher ? ", Преподаватель" : `, ${profileStore.group.name}` }}
    </el-button>
    <el-button v-if="profileStore.canViewCompetenceMatrix" @click="showStatistics" type="warning" title="Статистика прохождения тестирования" aria-label="Статистика прохождения тестирования">
      <el-icon>
        <TrendCharts />
      </el-icon>
    </el-button>
    <el-button v-if="profileStore.canViewCompetenceMatrix" @click="router.push({ name: 'competence-matrix' })" type="info" title="Матрица компетенций" aria-label="Матрица компетенций">
      <el-icon><Grid /></el-icon>
    </el-button>
    <el-button v-if="profileStore.isLoggedIn" @click="logout" type="primary">Выйти</el-button>
    <el-button v-else @click="goToLogin" type="primary">Войти</el-button>
  </el-button-group>
</template>

<script setup lang="ts">
import { ElMessage } from 'element-plus'
import type { MessageParams } from 'element-plus'
import { useRouter } from 'vue-router'
import { ProfileStore } from '@/stores'

const profileStore = ProfileStore()

const router = useRouter()

const goHome = () => {
  const role = profileStore.getUser?.role
  const level = Number(profileStore.group.education_level)
  if (profileStore.isLoggedIn && (role === 'user' || role === 'student') && (level === 1 || level === 2)) {
    router.push({ name: 'show-education-level', params: { id: level } })
    return
  }
  router.push({ name: 'home' })
}

const goToLogin = () => {
  router.push('/enter')
}

const showProfile = () => {
  router.push('/profile')
}

const showStatistics = () => {
  if (profileStore.hasRoleTeacher) {
    router.push({ name: 'analytic-group', params: { id: '' } })
    return
  }
  router.push({
    name: 'analytic-group',
    params: { id: 4 }
  })
}

const logout = () => {
  profileStore.logout()
  ElMessage({
    message: 'Выход выполнен!',
    type: 'success',
  } as MessageParams)
  router.push('/')
}
</script>

<style scoped>
#menu-btns {
  justify-self: end;
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  max-width: 100%;
  gap: 4px 0;
  font-size: 14px;
}
#menu-btns :deep(.el-button) {
  max-width: 100%;
  min-width: 0;
  height: auto;
  min-height: 40px;
  white-space: normal;
  overflow-wrap: anywhere;
}
#menu-btns :deep(.el-button .el-icon) {
  font-size: 20px;
  width: 20px;
  height: 20px;
  flex-shrink: 0;
  line-height: 1;
}
#menu-btns :deep(.el-button .el-icon svg) {
  width: 1em;
  height: 1em;
}
</style>
