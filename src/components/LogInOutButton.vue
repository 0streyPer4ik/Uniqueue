<template>
  <el-button-group id="menu-btns" size="large">
    <el-button v-if="profileStore.isLoggedIn" @click="showProfile" :type="getTagType">
      <el-icon>
        <User />
      </el-icon>
      {{ profileStore.fio }}{{ profileStore.hasRoleTeacher ? ", Преподаватель" : `, ${profileStore.group.name}` }}
    </el-button>
    <el-button v-if="profileStore.canViewCompetenceMatrix" @click="showStatistics" type="warning" title="Статистика прохождения тестирования" aria-label="Статистика прохождения тестирования">
      <el-icon>
        <TrendCharts />
      </el-icon>
    </el-button>
    <el-button v-if="profileStore.canViewCompetenceMatrix" @click="router.push({ name: 'competence-matrix' })" title="Матрица компетенций">
      <el-icon><Grid /></el-icon> Матрица компетенций
    </el-button>
    <el-button v-if="profileStore.isLoggedIn" @click="logout" type="primary">Выйти</el-button>
    <el-button v-else @click="goToLogin" type="success">Войти</el-button>
  </el-button-group>
</template>

<script setup lang="ts">
import { ElMessage } from 'element-plus'
import type { MessageParams } from 'element-plus'
import { useRouter } from 'vue-router'
import { ProfileStore } from '@/stores'
import { computed } from 'vue'

const profileStore = ProfileStore()

const getTagType = computed(() => {
  if (profileStore.hasRoleAdmin) {
    return 'danger'
  }
  return 'info'
})

const router = useRouter()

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
</style>
