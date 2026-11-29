<script setup>
import { ref, onBeforeMount, computed, watch } from "vue";
import HeaderNavbar from "@/components/HeaderNavbar.vue";
import AppIcon from "@/components/AppIcon.vue";
import StatCard from "@/components/StatCard.vue";
import ExportButtons from "@/components/ExportButtons.vue";
import InstrumentLogo from "@/components/InstrumentLogo.vue";
import InstrumentFormModal from "@/components/modals/InstrumentFormModal.vue";
import useProfileStore from "@/stores/profileStore";
import axios from "axios";
import { priceDifference } from "@/utils/instruments";
import ConfirmDeleteModal from "@/components/modals/ConfirmDeleteModal.vue";
import {
  formatCompact,
  formatDate,
  formatPrice,
  formatSigned,
} from "@/utils/format";
import { toFormData, errorText } from "@/utils/apiHelper";
import PaginationControls from "@/components/PaginationControls.vue";

const profileStore = useProfileStore();

const instrumentsList = ref([]);
const typesList = ref([]);
const isInstrumentModalOpen = ref(false);
const page = ref(1);
const totalCount = ref(0);
const pageSize = 20;
const stats = ref(null);

const emptyFilters = () => ({
  search: "",
  type: "",
  price_from: "",
  price_to: "",
  change: "",
  updated_date: "",
});
const filters = ref(emptyFilters());

async function loadInstruments() {
  const params = {
    ...filters.value,
    page: page.value,
    page_size: pageSize,
  };

  const [instruments, types, statsResponse] = await Promise.all([
    axios.get("/api/instrument/", {
      params,
    }),
    axios.get("/api/instrumenttype/", { params: { page_size: 100 } }),
    axios.get("/api/instrument/stats/", { params }),
  ]);
  instrumentsList.value = instruments.data.results;
  totalCount.value = instruments.data.count;
  typesList.value = types.data.results;
  stats.value = statsResponse.data;
}

onBeforeMount(loadInstruments);

watch(page, loadInstruments);

function resetFilters() {
  filters.value = emptyFilters();
}

const priceStats = computed(() => (stats.value?.count ? stats.value : null));

const upCount = computed(() => stats.value?.rising_count ?? 0);
const downCount = computed(() => stats.value?.falling_count ?? 0);

const countByType = computed(() => stats.value?.by_type ?? []);

watch(
  filters,
  () => {
    if (page.value !== 1) page.value = 1;
    else loadInstruments();
  },
  { deep: true },
);
const editingInstrument = ref(null);
const deletingInstrument = ref(null);
const formError = ref("");
const isSaving = ref(false);

function openCreate() {
  editingInstrument.value = null;
  formError.value = "";
  isInstrumentModalOpen.value = true;
}

function openEdit(instrument) {
  editingInstrument.value = instrument;
  formError.value = "";
  isInstrumentModalOpen.value = true;
}

async function saveInstrument(data) {
  formError.value = "";
  isSaving.value = true;
  try {
    const body = toFormData(data);
    if (editingInstrument.value) {
      await axios.patch(`/api/instrument/${editingInstrument.value.id}/`, body);
    } else {
      await axios.post("/api/instrument/", body);
    }
    isInstrumentModalOpen.value = false;
    await loadInstruments();
  } catch (e) {
    formError.value = errorText(e);
  } finally {
    isSaving.value = false;
  }
}

async function deleteInstrument() {
  try {
    await axios.delete(`/api/instrument/${deletingInstrument.value.id}/`);
    deletingInstrument.value = null;
    if (page.value > 1 && instrumentsList.value.length === 1) page.value -= 1;
    else await loadInstruments();
  } catch (e) {
    alert(errorText(e));
  }
}
</script>

<template>
  <HeaderNavbar />
  <main class="page">
    <div class="page-header">
      <div>
        <h1 class="page-title">Инструменты</h1>
        <p class="page-subtitle">
          Акции, криптовалюты и валютные пары по текущей цене
        </p>
      </div>
      <div v-if="profileStore.isSuperuser" class="page-actions">
        <button class="btn btn-primary" type="button" @click="openCreate">
          <AppIcon name="plus" />
          Добавить инструмент
        </button>
      </div>
    </div>

    <section class="stats-grid" aria-label="Статистика">
      <StatCard
        label="Инструментов"
        :value="totalCount"
        :hint="`по текущему фильтру: ${totalCount}`"
      />
      <StatCard
        label="Средняя цена"
        :value="priceStats ? `${formatCompact(priceStats.average)} ₽` : '-'"
        :hint="
          priceStats ? `медиана ${formatCompact(priceStats.median)} ₽` : ''
        "
      />
      <StatCard
        label="Мин / макс цена"
        :value="
          priceStats
            ? `${formatCompact(priceStats.cheapest.current_price)} / ${formatCompact(priceStats.priciest.current_price)} ₽`
            : '—'
        "
        :hint="
          priceStats
            ? `${priceStats.cheapest.ticker} / ${priceStats.priciest.ticker}`
            : ''
        "
      />
      <StatCard label="Растут / падают" hint="за последние 24 часа">
        <span class="text-up">{{ upCount }}</span> /
        <span class="text-down">{{ downCount }}</span>
      </StatCard>
      <StatCard
        label="По типам"
        :value="countByType.map((t) => t.count).join(' · ')"
        :hint="
          countByType
            .map((t) => t.instrument_type__name.toLowerCase())
            .join(' · ')
        "
      />
    </section>

    <section class="card">
      <div class="table-toolbar">
        <h2 class="table-toolbar-title">
          Каталог
          <span class="table-count">{{ totalCount }}</span>
        </h2>
        <div class="export-actions">
          <button
            class="btn btn-ghost btn-sm"
            type="button"
            @click="resetFilters"
          >
            Сбросить фильтры
          </button>
          <ExportButtons url="/api/instrument/export/" :params="filters" />
        </div>
      </div>
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th><span class="th-sort is-sorted">Инструмент ▲</span></th>
              <th>Тип</th>
              <th class="col-num"><span class="th-sort">Цена</span></th>
              <th class="col-num"><span class="th-sort">Изм. 24ч</span></th>
              <th class="col-num">Изм. ₽</th>
              <th>Обновлено</th>
              <th class="col-actions">Действия</th>
            </tr>
            <tr class="filter-row">
              <th>
                <label class="visually-hidden" for="f-ticker"
                  >Тикер или название</label
                >
                <input
                  id="f-ticker"
                  v-model="filters.search"
                  class="filter-input"
                  type="search"
                  placeholder="Тикер или название"
                />
              </th>
              <th>
                <label class="visually-hidden" for="f-type">Тип</label>
                <select
                  id="f-type"
                  class="filter-select"
                  v-model="filters.type"
                >
                  <option value="">Все типы</option>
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
                    v-model.number="filters.price_from"
                  />
                  <input
                    class="filter-input"
                    type="number"
                    placeholder="до"
                    v-model.number="filters.price_to"
                  />
                </div>
              </th>
              <th>
                <select class="filter-select" v-model="filters.change">
                  <option value="">Любое</option>
                  <option value="up">Рост</option>
                  <option value="down">Падение</option>
                </select>
              </th>
              <th></th>
              <th>
                <input
                  v-model="filters.updated_date"
                  class="filter-input"
                  type="date"
                />
              </th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="instrument in instrumentsList" :key="instrument.id">
              <td>
                <div class="cell-instrument">
                  <InstrumentLogo
                    :ticker="instrument.ticker"
                    :logo="instrument.logo"
                    :zoomable="false"
                  />
                  <span class="cell-instrument-text">
                    <router-link
                      :to="{
                        name: 'instrument',
                        params: { id: instrument.id },
                      }"
                      class="cell-instrument-ticker"
                    >
                      {{ instrument.ticker }}
                    </router-link>
                    <span class="cell-instrument-name">{{
                      instrument.name
                    }}</span>
                  </span>
                </div>
              </td>
              <td>
                <span class="badge badge-type">{{
                  instrument.instrument_type_name
                }}</span>
              </td>
              <td class="col-num num">
                {{ formatPrice(instrument.current_price) }} ₽
              </td>
              <td class="col-num">
                <span
                  class="price-change price-change-pill"
                  :class="
                    priceDifference(instrument) >= 0 ? 'is-up' : 'is-down'
                  "
                >
                  {{ formatSigned(instrument.change_percent) }}%
                </span>
              </td>
              <td
                class="col-num num"
                :class="
                  priceDifference(instrument) >= 0 ? 'text-up' : 'text-down'
                "
              >
                {{ formatSigned(priceDifference(instrument)) }}
              </td>
              <td class="text-muted text-sm num">
                {{ formatDate(instrument.price_updated_at) }}
              </td>
              <td class="col-actions">
                <div class="inline-row table-action-buttons">
                  <router-link
                    :to="{ name: 'instrument', params: { id: instrument.id } }"
                    class="btn btn-buy btn-sm"
                  >
                    Купить
                  </router-link>
                  <template v-if="profileStore.isSuperuser">
                    <button
                      class="btn btn-ghost btn-sm"
                      type="button"
                      @click="openEdit(instrument)"
                    >
                      <AppIcon name="edit" />
                    </button>
                    <button
                      class="btn btn-ghost btn-sm"
                      type="button"
                      @click="deletingInstrument = instrument"
                    >
                      <AppIcon name="trash" />
                    </button>
                  </template>
                </div>
              </td>
            </tr>
            <tr v-if="!instrumentsList.length">
              <td colspan="7" class="text-muted">
                Ничего не найдено — попробуйте изменить фильтры
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <div class="table-footer">
        <span>Показано {{ instrumentsList.length }} из {{ totalCount }}</span>
      </div>
      <PaginationControls
        v-model:page="page"
        :count="totalCount"
        :page-size="pageSize"
      />
    </section>
  </main>

  <InstrumentFormModal
    v-if="isInstrumentModalOpen"
    :instrument="editingInstrument"
    :instrument-types="typesList"
    :error="formError"
    :loading="isSaving"
    @close="isInstrumentModalOpen = false"
    @submit="saveInstrument"
  />
  <ConfirmDeleteModal
    v-if="deletingInstrument"
    :title="`Удалить ${deletingInstrument.ticker}?`"
    text="Вместе с инструментом удалятся его история цен, сделки и позиции во всех портфелях."
    @close="deletingInstrument = null"
    @confirm="deleteInstrument"
  />
</template>
