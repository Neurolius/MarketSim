<script setup>
import { ref, onBeforeMount, computed, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import HeaderNavbar from "@/components/HeaderNavbar.vue";
import EmptyState from "@/components/EmptyState.vue";
import InstrumentLogo from "@/components/InstrumentLogo.vue";
import PriceChart from "@/components/PriceChart.vue";
import BuyForm from "@/components/BuyForm.vue";
import ExportButtons from "@/components/ExportButtons.vue";
import ImageModal from "@/components/modals/ImageModal.vue";
import SellModal from "@/components/modals/SellModal.vue";
import axios from "axios";

import { priceDifference } from "@/utils/instruments";
import {
  formatPrice,
  formatQuantity,
  formatSigned,
  formatDate,
} from "@/utils/format";
import { toFormData, errorText } from "@/utils/apiHelper";
import { positionProfitPercent } from "@/utils/positions";
import { statusLabels } from "@/utils/labels";
import PaginationControls from "@/components/PaginationControls.vue";

const isLogoModalOpen = ref(false);
const sellPosition = ref(null);
const portfolioList = ref([]);
const instrument = ref(null);
const loadError = ref("");
const priceChange = computed(() =>
  instrument.value ? priceDifference(instrument.value) : 0,
);
const route = useRoute();
const router = useRouter();
const positionList = ref([]);
const priceHistoryList = ref([]);
const chartHistoryList = ref([]);
const historyStats = ref(null);
const positionCount = ref(0);
const historyCount = ref(0);
const pageSize = 20;
const positionPage = ref(1);
const historyPage = ref(1);

const historyFilters = ref({
  date_from: "",
  date_to: "",
  price_from: "",
  price_to: "",
});

async function loadInstrument() {
  const id = route.params.id;
  const [instrumentRes, portfolios, chartHistory, stats] = await Promise.all([
    axios.get(`/api/instrument/${id}/`, { params: { period: "day" } }),
    axios.get("/api/portfolio/", { params: { page_size: 100 } }),
    axios.get("/api/pricehistory/", {
      params: { instrument: id, page: 1, page_size: 100 },
    }),
    axios.get("/api/pricehistory/stats/", { params: { instrument: id } }),
  ]);
  instrument.value = instrumentRes.data;
  portfolioList.value = portfolios.data.results;
  chartHistoryList.value = chartHistory.data.results;
  historyStats.value = stats.data.count ? stats.data : null;
  await Promise.all([loadPositions(), loadHistory()]);
}

onBeforeMount(async () => {
  try {
    await loadInstrument();
  } catch (error) {
    if (error.response?.status === 404) {
      await router.replace("/404");
      return;
    }
    loadError.value = "Попробуйте обновить страницу.";
  }
});

async function loadPositions() {
  const { data } = await axios.get("/api/position/", {
    params: {
      instrument: route.params.id,
      page: positionPage.value,
      page_size: pageSize,
    },
  });
  positionList.value = data.results;
  positionCount.value = data.count;
}

async function loadHistory() {
  const params = {
    instrument: route.params.id,
    ...historyFilters.value,
    page: historyPage.value,
    page_size: pageSize,
  };

  const { data } = await axios.get("/api/pricehistory/", { params });
  priceHistoryList.value = data.results;
  historyCount.value = data.count;
}

const chartRecords = computed(() => [...chartHistoryList.value].reverse());

const chartLabels = computed(() =>
  chartRecords.value.map((r) => formatDate(r.timestamp)),
);
const chartPrices = computed(() =>
  chartRecords.value.map((r) => Number(r.price)),
);

const chartStats = computed(() => {
  const stats = historyStats.value;
  if (!stats || stats.count < 2) return null;
  const first = Number(stats.first);
  const last = Number(stats.last);
  return {
    first,
    min: Number(stats.min),
    max: Number(stats.max),
    change: first ? (last / first - 1) * 100 : 0,
  };
});

const buyForm = ref(null);
const submittedTrade = ref(null);
const buyError = ref("");
const sellError = ref("");
const isSubmitting = ref(false);

async function reloadPortfolios() {
  const { data } = await axios.get("/api/portfolio/", {
    params: { page_size: 100 },
  });
  portfolioList.value = data.results;
  await loadPositions();
}

async function createTrade(data) {
  submittedTrade.value = null;
  const response = await axios.post(
    "/api/trade/",
    toFormData({ ...data, instrument: instrument.value.id }),
  );
  submittedTrade.value = response.data;
}

async function onBuy(data) {
  buyError.value = "";
  isSubmitting.value = true;
  try {
    await createTrade({ ...data, order_type: "buy" });
    buyForm.value?.reset();
    await reloadPortfolios();
  } catch (e) {
    buyError.value = errorText(e);
  } finally {
    isSubmitting.value = false;
  }
}

function openSell(position) {
  sellError.value = "";
  sellPosition.value = position;
}

async function onSell(data) {
  sellError.value = "";
  isSubmitting.value = true;
  try {
    await createTrade({
      ...data,
      portfolio: sellPosition.value.portfolio,
      order_type: "sell",
    });
    sellPosition.value = null;
    await reloadPortfolios();
  } catch (e) {
    sellError.value = errorText(e);
  } finally {
    isSubmitting.value = false;
  }
}
watch(
  historyFilters,
  () => {
    if (historyPage.value !== 1) historyPage.value = 1;
    else loadHistory();
  },
  { deep: true },
);

watch(historyPage, loadHistory);
watch(positionPage, loadPositions);
</script>

<template>
  <HeaderNavbar />
  <main v-if="loadError" class="page">
    <section class="card">
      <EmptyState
        icon="alert"
        title="Не удалось открыть инструмент"
        :text="loadError"
        danger
      >
        <router-link :to="{ name: 'instruments' }" class="btn btn-secondary">
          В каталог
        </router-link>
      </EmptyState>
    </section>
  </main>
  <main v-else-if="instrument" class="page">
    <nav class="breadcrumbs" aria-label="Навигационная цепочка">
      <router-link :to="{ name: 'instruments' }">Инструменты</router-link>
      <span class="breadcrumbs-sep">/</span>
      <span>{{ instrument.ticker }}</span>
    </nav>

    <section class="instrument-hero">
      <InstrumentLogo
        :ticker="instrument.ticker"
        :logo="instrument.logo"
        large
        @open="isLogoModalOpen = true"
      />
      <div class="instrument-hero-title">
        <h1 class="page-title">
          {{ instrument.ticker }}
          <span class="instrument-hero-name">· {{ instrument.name }}</span>
        </h1>
        <div class="inline-row instrument-hero-meta">
          <span class="badge badge-type">{{
            instrument.instrument_type_name
          }}</span>
          <span class="text-muted text-sm"
            >Обновлено {{ formatDate(instrument.price_updated_at) }}</span
          >
        </div>
      </div>
      <div class="instrument-hero-price">
        <span class="instrument-hero-value"
          >{{ formatPrice(instrument.current_price) }} ₽</span
        >
        <span
          class="price-change"
          :class="priceChange >= 0 ? 'is-up' : 'is-down'"
        >
          {{ formatSigned(priceChange) }} ₽ ({{
            formatSigned(instrument.change_percent)
          }}%) за день
        </span>
      </div>
    </section>

    <div class="split-main">
      <section class="card">
        <div class="card-header">
          <h2 class="card-title">График цены</h2>
        </div>
        <div class="card-body">
          <PriceChart
            :labels="chartLabels"
            :prices="chartPrices"
            :is-up="(chartStats?.change ?? 0) >= 0"
          />
        </div>
        <div v-if="chartStats" class="chart-meta">
          <div>
            <div class="meta-label">Начальная цена</div>
            <div class="num text-strong">
              {{ formatPrice(chartStats.first) }} ₽
            </div>
          </div>
          <div>
            <div class="meta-label">Минимум</div>
            <div class="num text-strong">
              {{ formatPrice(chartStats.min) }} ₽
            </div>
          </div>
          <div>
            <div class="meta-label">Максимум</div>
            <div class="num text-strong">
              {{ formatPrice(chartStats.max) }} ₽
            </div>
          </div>
          <div>
            <div class="meta-label">Изменения за все время</div>
            <div
              class="price-change"
              :class="chartStats.change >= 0 ? 'is-up' : 'is-down'"
            >
              {{ formatSigned(chartStats.change) }}%
            </div>
          </div>
        </div>
      </section>

      <BuyForm
        ref="buyForm"
        :instrument="instrument"
        :portfolios="portfolioList"
        :error="buyError"
        :loading="isSubmitting"
        @submit="onBuy"
      />
    </div>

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
      <router-link
        :to="{ name: 'portfolio', params: { id: submittedTrade.portfolio } }"
      >
        Открыть портфель
      </router-link>
    </div>

    <div class="grid-2">
      <section class="card">
        <div class="table-toolbar">
          <h2 class="table-toolbar-title">
            Ваши позиции по {{ instrument.ticker }}
          </h2>
        </div>
        <div class="table-wrap">
          <table class="data-table data-table-compact">
            <thead>
              <tr>
                <th>Портфель</th>
                <th class="col-num">Кол-во</th>
                <th class="col-num">Ср. цена</th>
                <th class="col-num">П/У</th>
                <th class="col-actions"></th>
              </tr>
            </thead>
            <tbody>
              <tr v-if="!positionCount">
                <td colspan="5" class="text-muted">
                  В ваших портфелях нет этого инструмента
                </td>
              </tr>
              <tr v-for="position in positionList" :key="position.id">
                <td>
                  <router-link
                    :to="{
                      name: 'portfolio',
                      params: { id: position.portfolio },
                    }"
                  >
                    {{ position.portfolio_name }}
                  </router-link>
                </td>
                <td class="col-num num">
                  {{ formatQuantity(position.quantity) }}
                </td>
                <td class="col-num num">
                  {{ formatPrice(position.average_price) }} ₽
                </td>
                <td class="col-num">
                  <span
                    class="price-change"
                    :class="
                      Number(position.position_profit) >= 0
                        ? 'is-up'
                        : 'is-down'
                    "
                  >
                    {{ formatSigned(position.position_profit) }} ₽ ({{
                      formatSigned(positionProfitPercent(position))
                    }}%)
                  </span>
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
            </tbody>
          </table>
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
            История цен
            <span class="table-count">{{ historyCount }}</span>
          </h2>
          <div class="export-actions">
            <ExportButtons
              url="/api/pricehistory/export/"
              :params="{ instrument: route.params.id, ...historyFilters }"
            />
          </div>
        </div>
        <div class="table-wrap">
          <table class="data-table data-table-compact">
            <thead>
              <tr>
                <th>Дата и время</th>
                <th class="col-num">Цена</th>
                <th class="col-num">Изменение</th>
              </tr>
              <tr class="filter-row">
                <th>
                  <div class="filter-range">
                    <input
                      v-model="historyFilters.date_from"
                      class="filter-input"
                      type="date"
                    />
                    <input
                      v-model="historyFilters.date_to"
                      class="filter-input"
                      type="date"
                    />
                  </div>
                </th>
                <th>
                  <div class="filter-range">
                    <input
                      v-model.number="historyFilters.price_from"
                      class="filter-input"
                      type="number"
                      placeholder="от"
                    />
                    <input
                      v-model.number="historyFilters.price_to"
                      class="filter-input"
                      type="number"
                      placeholder="до"
                    />
                  </div>
                </th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="record in priceHistoryList" :key="record.id">
                <td class="num">{{ formatDate(record.timestamp) }}</td>
                <td class="col-num num">{{ formatPrice(record.price) }} ₽</td>
                <td class="col-num">
                  <span
                    class="price-change"
                    :class="record.change_percent >= 0 ? 'is-up' : 'is-down'"
                  >
                    {{ formatSigned(record.change_percent) }}%
                  </span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <div class="table-footer">
          <span v-if="historyStats"
            >Среднее: {{ formatPrice(historyStats.avg) }} ₽ · мин
            {{ formatPrice(historyStats.min) }} ₽ · макс
            {{ formatPrice(historyStats.max) }} ₽</span
          >
        </div>
        <PaginationControls
          v-if="historyCount"
          v-model:page="historyPage"
          :count="historyCount"
          :page-size="pageSize"
        />
      </section>
    </div>
  </main>

  <ImageModal
    v-if="isLogoModalOpen"
    :images="[{ image: instrument.logo ?? '' }]"
    :caption="`Логотип ${instrument.ticker}`"
    @close="isLogoModalOpen = false"
  />
  <SellModal
    v-if="sellPosition"
    :position="sellPosition"
    :portfolio-name="sellPosition.portfolio_name"
    :error="sellError"
    :loading="isSubmitting"
    @close="sellPosition = null"
    @submit="onSell"
  />
</template>

<style scoped>
.instrument-hero {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-4);
}

.instrument-hero-title {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.instrument-hero-name {
  color: var(--color-text-muted);
  font-weight: 500;
}

.instrument-hero-meta {
  gap: var(--space-2);
}

.instrument-hero-price {
  margin-left: auto;
  text-align: right;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.instrument-hero-value {
  font-size: var(--font-size-3xl);
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  line-height: 1.1;
}

.chart-meta {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: var(--space-3);
  padding: var(--space-4) var(--space-5);
  border-top: 1px solid var(--color-border);
}

@media (max-width: 760px) {
  .instrument-hero-price {
    margin-left: 0;
    text-align: left;
  }

  .instrument-hero-value {
    font-size: var(--font-size-2xl);
  }

  .chart-meta {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
