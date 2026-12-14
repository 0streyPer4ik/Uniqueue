<template>
  <div class="enter-over">
    <div class="enter-container">
      <div class="enter-card">
        <h2 class="enter-title">Вход</h2>

        <form @submit.prevent="handleLogin" class="enter-form">
          <div class="form-group">
            <label for="studentId" class="form-label">ID студента / логин</label>
            <input id="studentId" v-model="studentId" type="text" class="form-input" placeholder="Введите ваш ID" required autocomplete="off" />
          </div>

          <div class="form-group">
            <label for="password" class="form-label">Пароль</label>
            <input id="password" v-model="password" type="password" class="form-input" placeholder="Введите пароль" required autocomplete="off" />
          </div>

          <!-- <div class="remember-me">
            <el-checkbox v-model="rememberMe">Запомнить меня на этом ПК</el-checkbox>
          </div> -->

          <button type="submit" class="enter-btn" :disabled="isLoading">
            {{ isLoading ? "Вход..." : "Войти" }}
          </button>
        </form>
      </div>
    </div>
  </div>
</template>

<script lang="ts">
import { Vue } from "vue-class-component";
import { ElMessage } from "element-plus";
import type { MessageParams } from "element-plus";
import { ProfileStore } from "@/stores";


class StudentEnter extends Vue {
  studentId = ""
  password = ""
  isLoading = false
  rememberMe = false

  profileStore = ProfileStore()

  async handleLogin(): Promise<void> {
    this.isLoading = true;
    const loginResult = await this.profileStore.login(this.studentId, this.password)
    if (loginResult === "ok") {
      ElMessage({
        message: "Успешно вошли",
        type: "success",
      } as MessageParams)
      if (this.profileStore.hasRoleTeacher) {
        await this.$router.replace({ name: "competence-matrix" })
      } else if (this.profileStore.group.education_level) {
        window.location.replace('/education-level/' + this.profileStore.group.education_level)
      } else {
        window.location.replace('/')
      }
    } else {
      ElMessage({
        message: loginResult,
        type: "error",
      } as MessageParams)
    }
    this.isLoading = false
  }
}

export default StudentEnter;
</script>

<style scoped>
.enter-over {
  width: 100%;
  min-width: 0;
}

.enter-container {
  display: flex;
  justify-content: center;
  align-items: center;
  min-height: calc(100vh - 110px);
}

.enter-card {
  background: white;
  padding: 2rem;
  border-radius: 12px;
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.2);
  width: 100%;
  max-width: 400px;
}

.enter-title {
  text-align: center;
  margin-bottom: 1.5rem;
  color: #333;
}

.form-group {
  margin-bottom: 1rem;
}

.form-label {
  display: block;
  margin-bottom: 0.5rem;
  font-weight: 600;
  color: #555;
}

.form-input {
  width: 100%;
  padding: 0.75rem;
  border: 2px solid #e1e5e9;
  border-radius: 6px;
  font-size: 1rem;
  transition: border-color 0.3s;
}

.form-input:focus {
  outline: none;
  border-color: #667eea;
}

.enter-btn {
  width: 100%;
  padding: 0.75rem;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  color: white;
  border: none;
  border-radius: 6px;
  font-size: 1rem;
  font-weight: 600;
  cursor: pointer;
  transition: transform 0.2s;
}

.enter-btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.enter-btn:hover:not(:disabled) {
  transform: translateY(-2px);
}
</style>
