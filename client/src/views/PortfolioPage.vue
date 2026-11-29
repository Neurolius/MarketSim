<script setup>
import { onBeforeMount, ref, watch } from "vue";
import HeaderNavbar from "@/components/HeaderNavbar.vue";
import EmptyState from "@/components/EmptyState.vue";
import AppIcon from "@/components/AppIcon.vue";
import StatCard from "@/components/StatCard.vue";
import ExportButtons from "@/components/ExportButtons.vue";
import TradeImageGallery from "@/components/TradeImageGallery.vue";
import InstrumentLogo from "@/components/InstrumentLogo.vue";
import PortfolioFormModal from "@/components/modals/PortfolioFormModal.vue";
import ConfirmDeleteModal from "@/components/modals/ConfirmDeleteModal.vue";
import ImageModal from "@/components/modals/ImageModal.vue";
import SellModal from "@/components/modals/SellModal.vue";
import TradeEditModal from "@/components/modals/TradeEditModal.vue";

import { useRoute, useRouter } from "vue-router";
import axios from "axios";
import {
  formatPrice,
  formatQuantity,
  formatSigned,
  formatCompact,
  formatCompactSigned,
} from "@/utils/format";
import { toFormData, errorText } from "@/utils/apiHelper";
import { positionProfitPercent } from "@/utils/positions";
import {
  orderTypeLabels,
  executionTypeLabels,
  statusLabels,
} from "@/utils/labels";
import PaginationControls from "@/components/PaginationControls.vue";

const isEditOpen = ref(false);
const imageModal = ref(null);
const sellPosition = ref(null);
const editTrade = ref(null);

const route = useRoute();
const router = useRouter();

const portfolio = ref(null);
const loadError = ref("");
const positionList = ref([]);
const tradeList = ref([]);
const typesList = ref([]);
const portfolioStats = ref({
  balance: 0,
  positionsValue: 0,
  totalValue: 0,
  profit: 0,
  profitPercent: 0,
  positionsCount: 0,
  tradeCount: 0,
  pendingCount: 0,
});
const pageSize = 20;
const positionPage = ref(1);
const tradePage = ref(1);
const positionCount = ref(0);
const tradeCount = ref(0);

const emptyPositionFilters = () => ({
  ticker: "",
  type: "",
  quantity_from: "",
  quantity_to: "",
  value_from: "",
  value_to: "",
  result: "",
});
const positionFilters = ref(emptyPositionFilters());

const emptyTradeFilters = () => ({
  created: "",
  ticker: "",
  order_type: "",
  execution_type: "",
  status: "",
});
const tradeFilters = ref(emptyTradeFilters());

async function loadPositions() {
  const { data } = await axios.get("/api/position/", {
    params: {
      portfolio: route.params.id,
      ...positionFilters.value,
      page: positionPage.value,
      page_size: pageSize,
    },
  });
  positionList.value = data.results;
  positionCount.value = data.count;
}

async function loadTrades() {
  const { data } = await axios.get("/api/trade/", {
    params: {
      portfolio: route.params.id,
      ...tradeFilters.value,
      page: tradePage.value,
      page_size: pageSize,
    },
  });
  tradeList.value = data.results;
  tradeCount.value = data.count;
}

async function loadPortfolio() {
  const id = route.params.id;
  const [portfolioRes, typesRes, statsRes] = await Promise.all([
    axios.get(`/api/portfolio/${id}/`),
    axios.get("/api/instrumenttype/", { params: { page_size: 100 } }),
    axios.get("/api/portfolio/stats/", { params: { portfolio: id } }),
  ]);
  portfolio.value = portfolioRes.data;
  typesList.value = typesRes.data.results;
  portfolioStats.value = statsRes.data;
  await Promise.all([loadPositions(), loadTrades()]);
}

onBeforeMount(async () => {
  try {
    await loadPortfolio();
  } catch (error) {
    if (error.response?.status === 404) {
      await router.replace("/404");
      return;
    }
    loadError.value = "Попробуйте обновить страницу.";
  }
});

const formError = ref("");
const isSaving = ref(false);

function openEdit() {
  formError.value = "";
  isEditOpen.value = true;
}

async function savePortfolio(data) {
  formError.value = "";
  isSaving.value = true;
  try {
    await axios.patch(
      `/api/portfolio/${portfolio.value.id}/`,
      toFormData(data),
    );
    isEditOpen.value = false;
    await loadPortfolio();
  } catch (e) {
    formError.value = errorText(e);
  } finally {
    isSaving.value = false;
  }
}

async function deletePortfolio() {
  try {
    await axios.delete(`/api/portfolio/${portfolio.value.id}/`);
    router.push({ name: "portfolios" });
  } catch (e) {
    alert(errorText(e));
  }
}

const sellError = ref("");
const submittedTrade = ref(null);

function openSell(position) {
  sellError.value = "";
  sellPosition.value = position;
}

async function onSell(data) {
  sellError.value = "";
  submittedTrade.value = null;
  isSaving.value = true;
  try {
    const response = await axios.post(
      "/api/trade/",
      toFormData({
        ...data,
        portfolio: portfolio.value.id,
        instrument: sellPosition.value.instrument,
        order_type: "sell",
      }),
    );
    submittedTrade.value = response.data;
    sellPosition.value = null;
    await loadPortfolio();
  } catch (e) {
    sellError.value = errorText(e);
  } finally {
    isSaving.value = false;
  }
}

const tradeError = ref("");
const cancellingTrade = ref(null);

function openTradeEdit(trade) {
  tradeError.value = "";
  editTrade.value = trade;
}

async function saveTrade(data) {
  tradeError.value = "";
  isSaving.value = true;
  try {
    await axios.patch(`/api/trade/${editTrade.value.id}/`, toFormData(data));
    editTrade.value = null;
    await loadPortfolio();
  } catch (e) {
    tradeError.value = errorText(e);
  } finally {
    isSaving.value = false;
  }
}

function askCancelTrade(trade) {
  editTrade.value = null;
  cancellingTrade.value = trade;
}

async function cancelTrade() {
  try {
    await axios.post(`/api/trade/${cancellingTrade.value.id}/cancel/`);
    await loadPortfolio();
  } catch (e) {
    alert(errorText(e));
  } finally {
    cancellingTrade.value = null;
  }
}

watch(
  positionFilters,
  () => {
    if (positionPage.value !== 1) positionPage.value = 1;
    else loadPositions();
  },
  { deep: true },
);

watch(
  tradeFilters,
  () => {
    if (tradePage.value !== 1) tradePage.value = 1;
    else loadTrades();
  },
  { deep: true },
);

watch(positionPage, loadPositions);
watch(tradePage, loadTrades);
</script>

<template>
  <HeaderNavbar />
  <main v-if="loadError" class="page">
    <section class="card">
      <EmptyState
        icon="alert"
        title="Не удалось открыть портфель"
        :text="loadError"
        danger
      >
        <router-link :to="{ name: 'portfolios' }" class="btn btn-secondary">
          К портфелям
        </router-link>
      </EmptyState>
    </section>
  </main>
  <main v-else-if="portfolio" class="page">
    <nav class="breadcrumbs">
      <router-link :to="{ name: 'portfolios' }">Портфели</router-link>
      <span class="breadcrumbs-sep">/</span>
      <span>{{ portfolio.name }}</span>
    </nav>

    <section class="portfolio-hero">
      <button
        class="portfolio-hero-cover"
        type="button"
        @click="
          portfolio.cover_image &&
          (imageModal = {
            src: portfolio.cover_image,
            caption: `Обложка портфеля «${portfolio.name}»`,
          })
        "
      >
        <img v-if="portfolio.cover_image" :src="portfolio.cover_image" alt="" />
      </button>
      <div class="portfolio-hero-body">
        <div>
          <h1 class="page-title">{{ portfolio.name }}</h1>
          <p class="page-subtitle">Владелец {{ portfolio.user_name }}</p>
        </div>
        <div class="page-actions">
          <button class="btn btn-secondary" type="button" @click="openEdit">
            <AppIcon name="edit" />
            Изменить
          </button>
          <button class="btn btn-danger" type="button" @click="deletePortfolio">
            <AppIcon name="trash" />
            Удалить
          </button>
        </div>
      </div>
    </section>

    <section class="stats-grid">
      <StatCard
        label="Стоимость"
        :value="`${formatCompact(portfolioStats.totalValue)} ₽`"
        hint="баланс + позиции"
      />
      <StatCard
        label="Баланс"
        :value="`${formatCompact(portfolioStats.balance)} ₽`"
        hint="доступно для покупок"
      />
      <StatCard
        label="В позициях"
        :value="`${formatCompact(portfolioStats.positionsValue)} ₽`"
        :hint="`инструментов: ${portfolioStats.positionsCount}`"
      />
      <StatCard
        label="П/У по позициям"
        :value="`${formatCompactSigned(portfolioStats.profit)} ₽`"
        :hint="`${formatSigned(portfolioStats.profitPercent)}% от вложенного`"
        :tone="portfolioStats.profit >= 0 ? 'up' : 'down'"
      />
      <StatCard
        label="Сделок"
        :value="portfolioStats.tradeCount"
        :hint="`ожидают исполнения: ${portfolioStats.pendingCount}`"
      />
    </section>

    <div
      v-if="submittedTrade"
      class="alert"
      :class="
        submittedTrade.status === 'cancelled' ? 'alert-error' : 'alert-info'
      "
    >
      <span>
        Заявка №{{ submittedTrade.id }}:
        {{ statusLabels[submittedTrade.status] }}.
        <template v-if="submittedTrade.status === 'pending'">
          Баланс и позиции изменятся при исполнении.
        </template>
      </span>
    </div>

    <section class="card">
      <div class="table-toolbar">
        <h2 class="table-toolbar-title">
          Позиции
          <span class="table-count">{{ positionCount }}</span>
        </h2>
        <div class="export-actions">
          <ExportButtons
            url="/api/position/export/"
            :params="{ portfolio: route.params.id, ...positionFilters }"
          />
        </div>
      </div>
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>Инструмент</th>
              <th>Тип</th>
              <th class="col-num">Кол-во</th>
              <th class="col-num">Ср. цена</th>
              <th class="col-num">Текущая цена</th>
              <th class="col-num">Стоимость</th>
              <th class="col-num">
                <span class="th-sort is-sorted">П/У ▼</span>
              </th>
              <th class="col-actions"></th>
            </tr>
            <tr class="filter-row">
              <th>
                <input
                  v-model="positionFilters.ticker"
                  class="filter-input"
                  type="search"
                  placeholder="Тикер"
                  aria-label="Тикер"
                />
              </th>
              <th>
                <select v-model="positionFilters.type" class="filter-select">
                  <option value="">Все</option>
                  <option
                    v-for="type in typesList"
                    :key="type.id"
                    :value="type.id"
                  >
                    {{ type.name }}
                  </option>
                </select>
              </th>
              <th>
                <div class="filter-range">
                  <input
                    class="filter-input"
                    type="number"
                    placeholder="от"
                    v-model.number="positionFilters.quantity_from"
                  />
                  <input
                    class="filter-input"
                    type="number"
                    placeholder="до"
                    v-model.number="positionFilters.quantity_to"
                  />
                </div>
              </th>
              <th></th>
              <th></th>
              <th>
                <div class="filter-range">
                  <input
                    class="filter-input"
                    type="number"
                    placeholder="от"
                    v-model.number="positionFilters.value_from"
                  />
                  <input
                    class="filter-input"
                    type="number"
                    placeholder="до"
                    v-model.number="positionFilters.value_to"
                  />
                </div>
              </th>
              <th>
                <select class="filter-select" v-model="positionFilters.result">
                  <option value="">Все</option>
                  <option value="profit">Прибыль</option>
                  <option value="loss">Убыток</option>
                </select>
              </th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="position in positionList" :key="position.id">
              <td>
                <div class="cell-instrument">
                  <InstrumentLogo
                    :ticker="position.instrument_info.ticker"
                    :logo="position.instrument_info.logo"
                    :zoomable="false"
                  />
                  <span class="cell-instrument-text">
                    <router-link
                      :to="{
                        name: 'instrument',
                        params: { id: position.instrument_info.id },
                      }"
                      class="cell-instrument-ticker"
                    >
                      {{ position.instrument_info.ticker }}
                    </router-link>
                    <span class="cell-instrument-name">{{
                      position.instrument_info.name
                    }}</span>
                  </span>
                </div>
              </td>
              <td>
                <span class="badge badge-type">{{
                  position.instrument_info.instrument_type_name
                }}</span>
              </td>
              <td class="col-num num">
                {{ formatQuantity(position.quantity) }}
              </td>
              <td class="col-num num">
                {{ formatPrice(position.average_price) }} ₽
              </td>
              <td class="col-num num">
                {{ formatPrice(position.instrument_info.current_price) }} ₽
              </td>
              <td class="col-num num">
                {{ formatPrice(position.position_value) }} ₽
              </td>
              <td class="col-num">
                <div
                  class="price-change"
                  :class="
                    Number(position.position_profit) >= 0 ? 'is-up' : 'is-down'
                  "
                >
                  {{ formatSigned(position.position_profit) }} ₽
                </div>
                <div
                  class="price-change text-xs"
                  :class="
                    Number(position.position_profit) >= 0 ? 'is-up' : 'is-down'
                  "
                >
                  {{ formatSigned(positionProfitPercent(position)) }}%
                </div>
              </td>
              <td class="col-actions">
                <button
                  class="btn btn-sell btn-sm"
                  type="button"
                  @click="openSell(position)"
                >
                  Продать
                </button>
              </td>
            </tr>
            <tr v-if="!positionList.length">
              <td colspan="8" class="text-muted">Позиций нет</td>
            </tr>
          </tbody>
        </table>
      </div>
      <div class="table-footer">
        <span
          >Итого в позициях:
          <strong class="num"
            >{{ formatPrice(portfolioStats.positionsValue) }} ₽</strong
          ></span
        >
        <span
          >Общий П/У:
          <span
            class="price-change"
            :class="portfolioStats.profit >= 0 ? 'is-up' : 'is-down'"
            >{{ formatSigned(portfolioStats.profit) }} ₽</span
          >
        </span>
      </div>
      <PaginationControls
        v-if="positionCount"
        v-model:page="positionPage"
        :count="positionCount"
        :page-size="pageSize"
      />
    </section>

    <section class="card">
      <div class="table-toolbar">
        <h2 class="table-toolbar-title">
          Сделки портфеля
          <span class="table-count">{{ tradeCount }}</span>
        </h2>
        <div class="export-actions">
          <ExportButtons
            url="/api/trade/export/"
            :params="{ portfolio: route.params.id, ...tradeFilters }"
          />
        </div>
      </div>
      <div class="table-wrap">
        <table class="data-table data-table-compact">
          <thead>
            <tr>
              <th>Создана</th>
              <th>Инструмент</th>
              <th>Операция</th>
              <th>Исполнение</th>
              <th class="col-num">Кол-во</th>
              <th class="col-num">Лимит</th>
              <th class="col-num">Цена исп.</th>
              <th>Статус</th>
              <th>Фото</th>
              <th class="col-actions"></th>
            </tr>
            <tr class="filter-row">
              <th>
                <input
                  class="filter-input"
                  type="date"
                  v-model="tradeFilters.created"
                />
              </th>
              <th>
                <input
                  class="filter-input"
                  type="search"
                  placeholder="Тикер"
                  v-model="tradeFilters.ticker"
                />
              </th>
              <th>
                <select class="filter-select" v-model="tradeFilters.order_type">
                  <option value="">Все</option>
                  <option value="buy">Покупка</option>
                  <option value="sell">Продажа</option>
                </select>
              </th>
              <th>
                <select
                  v-model="tradeFilters.execution_type"
                  class="filter-select"
                >
                  <option value="">Все</option>
                  <option value="market">Рыночная</option>
                  <option value="limit">Лимитная</option>
                </select>
              </th>
              <th></th>
              <th></th>
              <th></th>
              <th>
                <select class="filter-select" v-model="tradeFilters.status">
                  <option value="">Все</option>
                  <option value="pending">Ожидает</option>
                  <option value="executed">Исполнена</option>
                  <option value="cancelled">Отменена</option>
                </select>
              </th>
              <th></th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="trade in tradeList" :key="trade.id">
              <td class="num">
                {{ new Date(trade.created_at).toLocaleString() }}
              </td>
              <td>
                <router-link
                  :to="{ name: 'instrument', params: { id: trade.instrument } }"
                >
                  <strong>{{ trade.instrument_info.ticker }}</strong>
                </router-link>
              </td>
              <td>
                <span class="badge" :class="`badge-${trade.order_type}`">
                  {{ orderTypeLabels[trade.order_type] }}
                </span>
              </td>
              <td>
                <span class="badge badge-exec">{{
                  executionTypeLabels[trade.execution_type]
                }}</span>
              </td>
              <td class="col-num num">{{ formatQuantity(trade.quantity) }}</td>
              <td class="col-num num" :class="{ 'text-muted': !trade.price }">
                {{ trade.price ? `${formatPrice(trade.price)} ₽` : "—" }}
              </td>
              <td
                class="col-num num"
                :class="{ 'text-muted': !trade.execution_price }"
              >
                {{
                  trade.execution_price
                    ? `${formatPrice(trade.execution_price)} ₽`
                    : "—"
                }}
              </td>
              <td>
                <span class="badge" :class="`badge-${trade.status}`">
                  {{ statusLabels[trade.status] }}
                </span>
              </td>
              <td>
                <TradeImageGallery
                  :images="trade.images"
                  :caption="`Сделка ${trade.instrument_info.ticker}`"
                />
                <span v-if="!trade.images?.length" class="text-muted">—</span>
              </td>
              <td class="col-actions">
                <template v-if="trade.status === 'pending'">
                  <button
                    class="btn btn-ghost btn-sm"
                    type="button"
                    @click="openTradeEdit(trade)"
                  >
                    Изменить
                  </button>
                  <button
                    class="btn btn-danger btn-sm"
                    type="button"
                    @click="cancellingTrade = trade"
                  >
                    Отменить
                  </button>
                </template>
              </td>
            </tr>
            <tr v-if="!tradeList.length">
              <td colspan="10" class="text-muted">Сделок нет</td>
            </tr>
          </tbody>
        </table>
      </div>
      <div class="table-footer">
        <span>Показано {{ tradeList.length }} из {{ tradeCount }}</span>
      </div>
      <PaginationControls
        v-if="tradeCount"
        v-model:page="tradePage"
        :count="tradeCount"
        :page-size="pageSize"
      />
    </section>
  </main>

  <PortfolioFormModal
    v-if="isEditOpen"
    :portfolio="portfolio"
    :error="formError"
    :loading="isSaving"
    @close="isEditOpen = false"
    @submit="savePortfolio"
  />
  <ConfirmDeleteModal
    v-if="cancellingTrade"
    :title="`Отменить заявку по ${cancellingTrade.instrument_info.ticker}?`"
    text="Заявка получит статус «Отменена» и больше не исполнится. Вернуть её нельзя."
    confirm-text="Отменить заявку"
    @close="cancellingTrade = null"
    @confirm="cancelTrade"
  />
  <ImageModal
    v-if="imageModal"
    :images="[{ image: imageModal.src }]"
    :caption="imageModal.caption"
    @close="imageModal = null"
  />
  <SellModal
    v-if="sellPosition"
    :position="sellPosition"
    :portfolio-name="portfolio.name"
    :error="sellError"
    :loading="isSaving"
    @close="sellPosition = null"
    @submit="onSell"
  />
  <TradeEditModal
    v-if="editTrade"
    :trade="editTrade"
    :error="tradeError"
    :loading="isSaving"
    @close="editTrade = null"
    @submit="saveTrade"
    @cancel-trade="askCancelTrade(editTrade)"
  />
</template>

<style scoped>
.portfolio-hero {
  position: relative;
  overflow: hidden;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  background: var(--color-surface);
}

.portfolio-hero-cover {
  display: block;
  width: 100%;
  height: 160px;
  padding: 0;
  border: 0;
  background: repeating-linear-gradient(
    135deg,
    #e3e8f0 0 12px,
    #d9dfe9 12px 24px
  );
  cursor: zoom-in;
}

.portfolio-hero-cover img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.portfolio-hero-body {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: var(--space-4);
  padding: var(--space-5);
}
</style>
