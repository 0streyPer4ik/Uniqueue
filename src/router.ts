import { createRouter, createWebHistory } from "vue-router"
import HomeView from "./views/HomeView.vue"
import ProfileView from "./views/ProfileView.vue"
import SubjectView from "./views/SubjectView.vue"
import EducationLevelView from "./views/EducationLevelView.vue"
import AnalyticGroupView from "./views/AnalyticGroupView.vue"
import CompetenceMatrixView from "./views/CompetenceMatrixView.vue"
import EditQuestion from "./components/forms/EditQuestion.vue"
import AllQuestionsList from "./components/forms/AllQuestionsList.vue"
import CreateQuestion from "./components/forms/CreateQuestion.vue"
import StudentEnter from "./views/StudentEnter.vue"
import Dashboard from "./components/forms/Dashboard.vue"
import NotFound from "./views/NotFound.vue"
import { ProfileStore } from "@/stores"

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: "/",
      name: "home",
      component: HomeView,
      meta: { title: "АКИТ тестирование", requiresAuth: false },
    },
    {
      path: "/profile",
      name: "profile",
      component: ProfileView,
      meta: { title: "АКИТ тестирование", requiresAuth: true },
    },
    {
      path: "/education-level/:id",
      name: "show-education-level",
      component: EducationLevelView,
      meta: { title: "АКИТ тестирование", requiresAuth: false },
    },
    {
      path: "/testing/education_level/:education_level/mix",
      name: "show-testing-mix",
      component: SubjectView,
      meta: { title: "АКИТ тестирование", requiresAuth: false },
    },
    {
      path: "/testing/education_level/:education_level/mix/0",
      redirect: to => ({ name: "show-testing-mix", params: { education_level: to.params.education_level }, query: to.query, hash: to.hash }),
    },
    {
      path: "/testing/education_level/:education_level/:attempt_type/:attempt_type_id",
      name: "show-testing",
      component: SubjectView,
      meta: { title: "АКИТ тестирование", requiresAuth: false },
    },
    {
      path: "/testing/:attempt_type/:attempt_type_id",
      name: "show-testing-legacy",
      component: SubjectView,
      meta: { title: "АКИТ тестирование", requiresAuth: false },
    },
    {
      path: "/subject/:id",
      name: "show-subject",
      component: SubjectView,
      meta: { title: "АКИТ тестирование", requiresAuth: false },
    },
    {
      path: "/analytic/group/:id?",
      name: "analytic-group",
      component: AnalyticGroupView,
      meta: { title: "АКИТ аналитика группы", requiresAuth: false },
    },
    {
      path: "/analytic/competence-matrix",
      name: "competence-matrix",
      component: CompetenceMatrixView,
      meta: { title: "Матрица компетенций", requiresAuth: true, requiresMatrixAccess: true },
    },
    {
      path: "/edit/:id",
      name: "edit",
      component: EditQuestion,
      meta: { title: "Редактирование вопроса", requiresAuth: true, requiresAdmin: true },
    },
    {
      path: "/list",
      name: "list",
      component: AllQuestionsList,
      meta: { title: "Все вопросы", requiresAuth: true, requiresAdmin: true },
    },
    {
      path: "/new",
      name: "new",
      component: CreateQuestion,
      meta: { title: "Новый вопрос", requiresAuth: true, requiresAdmin: true },
    },
    {
      path: "/enter",
      name: "enter",
      component: StudentEnter,
      meta: { title: "Вход", requiresAuth: false },
    },
    {
      path: "/dashboard",
      name: "dashboard",
      component: Dashboard,
      meta: { title: "Dashboard", requiresAuth: true, requiresAdmin: true },
    },
    {
      path: "/:pathMatch(.*)*",
      name: "not-found",
      component: NotFound,
      meta: { title: "404", requiresAuth: false },
    },
  ],
})

router.beforeEach((to) => {
  const profileStore = ProfileStore()
  if (to.meta.requiresAuth && !profileStore.isLoggedIn) return { name: "enter" }
  if (to.meta.requiresMatrixAccess && !profileStore.canViewCompetenceMatrix) return { name: "home" }
  if (to.meta.requiresAdmin && !profileStore.hasRoleAdmin) return { name: "home" }
  return true
})

router.afterEach((to) => {
  document.title = (to.meta.title as string) ?? "АКИТ - тестирование"
})

export default router
