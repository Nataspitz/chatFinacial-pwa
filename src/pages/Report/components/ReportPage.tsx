import { useAuditPreference } from '../../../contexts/AuditContext'
import type { Transaction } from '../../../types/transaction.types'
import { ClassificationModal } from './ClassificationModal'
import { useMemo, useState } from 'react'
import { LoadingState } from '../../../components/organisms/LoadingState/LoadingState'
import { PageTemplate } from '../../../components/templates/PageTemplate/PageTemplate'
import { useAuth } from '../../../contexts/AuthContext'
import { getFinancialAuditLockCutoffDate } from '../../../services/financial-audit-lock'
import { getDefaultPaymentMethodByType } from '../../../types/transaction-settings.types'
import { getDefaultTransactionCategory } from '../../../utils/transaction-categories'
import { getFinancialReportAmount } from '../../../utils/transaction-reports'
import { PageHeader } from './PageHeader'
import { MobileActionsDrawer } from './MobileActionsDrawer'
import { ReportTransactionsGrid } from './ReportTransactionsGrid'
import { ReportAgendaView } from './ReportAgendaView'
import { ReportSearchFilterBar } from './ReportSearchFilterBar'
import { ReportViewSwitcher } from './ReportViewSwitcher'
import { ReportListFilterModal } from './ReportListFilterModal'
import { DeleteTransactionModal } from './DeleteTransactionModal'
import { ConfirmTransactionModal } from './ConfirmTransactionModal'
import { ExportReportModal } from './ExportReportModal'
import { CreateTransactionModal } from './CreateTransactionModal'
import { CategoryManagerModal } from './CategoryManagerModal'
import { ReimburseTransactionModal } from './ReimburseTransactionModal'
import { TransactionAllocationModal } from './TransactionAllocationModal'
import { formatDate, getTodayDate } from './report-page.date-utils'
import { formatCurrency } from './report-page.utils'
import { useReportData } from '../hooks/useReportData'
import { useReportFilters } from '../hooks/useReportFilters'
import { useReportExport } from '../hooks/useReportExport'
import { useReportCategories } from '../hooks/useReportCategories'
import { useReportCreateTransaction } from '../hooks/useReportCreateTransaction'
import { useReportTransactionActions } from '../hooks/useReportTransactionActions'
import { getStoredReportLayout, storeReportLayout, type ReportLayoutMode } from '../report-layout-preference'
import styles from '../Report.module.css'

export const ReportPage = (): JSX.Element => {
  const { user } = useAuth()
  const [isMobileActionsDrawerOpen, setIsMobileActionsDrawerOpen] = useState(false)
  const [layoutMode, setLayoutMode] = useState<ReportLayoutMode>(() => getStoredReportLayout())
  const { enabled } = useAuditPreference()
  const [classification, setClassification] = useState<Transaction | null>(null)
  const auditLockCutoffDate = enabled ? getFinancialAuditLockCutoffDate() : ''
  const {
    transactions,
    setTransactions,
    isLoading,
    error,
    setError,
    categoryOptions,
    cashPlanningOptions,
    transactionSettings,
    toastMessage,
    setToastMessage,
    loadTransactions,
    loadCategories,
    loadCashPlanningOptions
  } = useReportData()

  const create = useReportCreateTransaction({
    transactionSettings,
    loadTransactions,
    loadCategories,
    loadCashPlanningOptions
  })

  const categories = useReportCategories({
    loadCategories,
    setCreateFeedback: create.setCreateFeedback
  })

  const transactionActions = useReportTransactionActions({
    transactions,
    setTransactions,
    transactionSettings,
    loadTransactions,
    loadCategories,
    loadCashPlanningOptions,
    setError,
    setToastMessage,
    setCreateForm: create.setCreateForm,
    setCreateFeedback: create.setCreateFeedback,
    setNewCategoryName: categories.setNewCategoryName,
    setIsCreateModalOpen: create.setIsCreateModalOpen,
    setIsMobileActionsDrawerOpen
  })

  const filters = useReportFilters(transactions)
  const reportExport = useReportExport(transactions, (user?.user_metadata ?? {}) as Record<string, unknown>, filters.byConfirmation)
  const entries = useMemo(() => filters.mainTransactions.filter((item) => item.type === 'entrada'), [filters.mainTransactions])
  const outcomes = useMemo(() => filters.mainTransactions.filter((item) => item.type === 'saida'), [filters.mainTransactions])
  const futureEntries = useMemo(() => filters.futureTransactions.filter((item) => item.type === 'entrada'), [filters.futureTransactions])
  const futureOutcomes = useMemo(() => filters.futureTransactions.filter((item) => item.type === 'saida'), [filters.futureTransactions])
  const timelineTransactions = useMemo(
    () => [...filters.mainTransactions, ...filters.futureTransactions],
    [filters.mainTransactions, filters.futureTransactions]
  )
  const totalEntries = useMemo(() => entries.reduce((acc, item) => acc + getFinancialReportAmount(item), 0), [entries])
  const totalOutcomes = useMemo(() => outcomes.reduce((acc, item) => acc + getFinancialReportAmount(item), 0), [outcomes])
  const totalFutureEntries = useMemo(() => futureEntries.reduce((acc, item) => acc + getFinancialReportAmount(item), 0), [futureEntries])
  const totalFutureOutcomes = useMemo(() => futureOutcomes.reduce((acc, item) => acc + getFinancialReportAmount(item), 0), [futureOutcomes])
  const resultBalance = useMemo(() => totalEntries - totalOutcomes, [totalEntries, totalOutcomes])

  const handleLayoutModeChange = (value: ReportLayoutMode): void => {
    setLayoutMode(value)
    storeReportLayout(value)
  }

  const startEdit = (transaction: Transaction) => {
    if (transactionActions.isActionLocked(transaction)) setClassification(transaction)
    else transactionActions.handleEditStart(transaction)
  }

  const handleOpenCreateTransaction = (): void => {
    create.setCreateFeedback('')
    categories.setNewCategoryName('')
    create.setCreateForm((prev) => ({
      ...prev,
      date: getTodayDate(),
      paymentMethod: getDefaultPaymentMethodByType(transactionSettings, prev.type),
      isMonthlyCost: prev.type === 'saida' ? transactionSettings.defaultMonthlyCostSaida : false,
      installmentCount: 1,
      category: getDefaultTransactionCategory(),
      cashPlanningGoalId: ''
    }))
    create.setIsCreateModalOpen(true)
    setIsMobileActionsDrawerOpen(false)
  }

  const handleOpenCategories = (): void => {
    categories.setCategoryType('saida')
    categories.setCategoryFeedback('')
    categories.setNewCategoryName('')
    categories.setIsCreateCategoryOpen(false)
    categories.setEditingCategoryId(null)
    categories.setEditingCategoryName('')
    categories.setIsCategoryModalOpen(true)
    setIsMobileActionsDrawerOpen(false)
  }

  const handleOpenExportModal = (): void => {
    reportExport.setExportFeedback('')
    reportExport.setExportForm((prev) => ({
      ...prev,
      year: filters.selectedYear === 'all' ? prev.year : filters.selectedYear,
      periodType: filters.selectedMonth === 'all' ? 'year' : filters.selectedDay === 'all' ? 'month' : 'day',
      month: filters.selectedMonth === 'all' ? prev.month : filters.selectedMonth,
      day: filters.selectedDay === 'all' ? prev.day : filters.selectedDay
    }))
    reportExport.setIsExportModalOpen(true)
    setIsMobileActionsDrawerOpen(false)
  }

  return (
    <PageTemplate className={styles.page}>
      {classification && (
        <ClassificationModal transaction={classification}
          categories={categoryOptions[classification.type].map(item => item.name)}
          onClose={() => setClassification(null)}
          onSaved={() => {
            setClassification(null)
            setToastMessage('Classificação atualizada.')
            void loadTransactions()
            window.dispatchEvent(new Event('financial-data-updated'))
          }} />
      )}
      <PageHeader
        onCreate={handleOpenCreateTransaction}
        onManageCategories={handleOpenCategories}
        onExportReport={handleOpenExportModal}
        onOpenMobileActions={() => setIsMobileActionsDrawerOpen(true)}
        isExporting={reportExport.isExporting}
        disabled={isLoading}
      />

      <MobileActionsDrawer
        open={isMobileActionsDrawerOpen}
        isExporting={reportExport.isExporting}
        disabled={isLoading}
        onClose={() => setIsMobileActionsDrawerOpen(false)}
        onCreate={handleOpenCreateTransaction}
        onManageCategories={handleOpenCategories}
        onExportReport={handleOpenExportModal}
      />

      <ReportSearchFilterBar
        searchTerm={filters.searchTerm}
        hasActiveFilter={filters.hasActiveCombinedFilter}
        onSearchChange={filters.setSearchTerm}
        onOpenFilters={() => {
          filters.setDraftCombinedFilter({
            selectedYear: filters.selectedYear,
            selectedMonth: filters.selectedMonth,
            selectedDay: filters.selectedDay,
            operationType: filters.appliedListFilter.operationType,
            maxAmountLimit: filters.appliedListFilter.maxAmountLimit
          })
          filters.setIsListFilterModalOpen(true)
        }}
        onClearFilters={filters.handleClearListFilter}
      />

      <label className={styles.dateBasis}>
        <strong>{filters.periodLabel}</strong>
        <select aria-label="Filtrar período por" value={filters.byConfirmation ? 'confirmed' : 'scheduled'}
          onChange={event => filters.setByConfirmation(event.target.value === 'confirmed')}>
          <option value="scheduled">Data do lançamento / previsão</option>
          <option value="confirmed">Data de confirmação</option>
        </select>
      </label>
      <ReportViewSwitcher value={layoutMode} onChange={handleLayoutModeChange} />

      {isLoading && <LoadingState label="Carregando transações..." />}
      {error && <p className={styles.error}>{error}</p>}
      {toastMessage ? <div className={styles.toastSuccess}>{toastMessage}</div> : null}

      {!isLoading && layoutMode === 'list' ? (
        <ReportTransactionsGrid
          entries={entries}
          outcomes={outcomes}
          futureEntries={futureEntries}
          futureOutcomes={futureOutcomes}
          totalEntries={totalEntries}
          totalOutcomes={totalOutcomes}
          totalFutureEntries={totalFutureEntries}
          totalFutureOutcomes={totalFutureOutcomes}
          resultBalance={resultBalance}
          categoryOptions={{
            entrada: categoryOptions.entrada.map((item) => item.name),
            saida: categoryOptions.saida.map((item) => item.name)
          }}
          deletingId={transactionActions.deletingId}
          confirmingId={transactionActions.confirmingId}
          editingId={transactionActions.editingId}
          editingDraft={transactionActions.editingDraft}
          isSavingEdit={transactionActions.isSavingEdit}
          formatCurrency={formatCurrency}
          formatDate={formatDate}
          onDelete={transactionActions.handleDelete}
          onConfirmStart={transactionActions.handleConfirmStart}
          onDuplicate={transactionActions.handleDuplicateTransaction}
          onAllocationStart={(transaction) => {
            void transactionActions.handleAllocationStart(transaction)
          }}
          onRefundStart={transactionActions.handleRefundStart}
          onEditStart={startEdit}
          onEditCancel={transactionActions.handleEditCancel}
          onEditChange={transactionActions.handleEditChange}
          onEditSave={transactionActions.handleEditSave}
          isActionLocked={transactionActions.isActionLocked}
        />
      ) : null}

      {!isLoading && layoutMode === 'agenda' ? (
        <ReportAgendaView
          key={filters.periodLabel + filters.byConfirmation}
          byConfirmation={filters.byConfirmation}
          transactions={timelineTransactions}
          categoryOptions={{
            entrada: categoryOptions.entrada.map((item) => item.name),
            saida: categoryOptions.saida.map((item) => item.name)
          }}
          deletingId={transactionActions.deletingId}
          confirmingId={transactionActions.confirmingId}
          editingId={transactionActions.editingId}
          editingDraft={transactionActions.editingDraft}
          isSavingEdit={transactionActions.isSavingEdit}
          formatCurrency={formatCurrency}
          formatDate={formatDate}
          onDelete={transactionActions.handleDelete}
          onConfirmStart={transactionActions.handleConfirmStart}
          onDuplicate={transactionActions.handleDuplicateTransaction}
          onAllocationStart={(transaction) => {
            void transactionActions.handleAllocationStart(transaction)
          }}
          onRefundStart={transactionActions.handleRefundStart}
          onEditStart={startEdit}
          onEditCancel={transactionActions.handleEditCancel}
          onEditChange={transactionActions.handleEditChange}
          onEditSave={transactionActions.handleEditSave}
          isActionLocked={transactionActions.isActionLocked}
        />
      ) : null}

      <ReportListFilterModal
        open={filters.isListFilterModalOpen}
        draft={filters.draftCombinedFilter}
        yearOptions={filters.yearOptions}
        dayOptions={filters.combinedFilterDayOptions}
        amountRangeMax={filters.amountRangeMax}
        formatCurrency={formatCurrency}
        setDraft={filters.setDraftCombinedFilter}
        onClose={() => filters.setIsListFilterModalOpen(false)}
        onApply={filters.handleApplyListFilter}
        onClear={filters.handleClearListFilter}
      />

      <DeleteTransactionModal
        transaction={transactionActions.deleteCandidate}
        deletingId={transactionActions.deletingId}
        onClose={() => {
          if (transactionActions.deletingId !== null) return
          transactionActions.setDeleteCandidate(null)
        }}
        onConfirm={() => void transactionActions.handleConfirmDelete()}
      />

      <ConfirmTransactionModal
        transaction={transactionActions.confirmCandidate}
        confirmingId={transactionActions.confirmingId}
        onClose={() => {
          if (transactionActions.confirmingId !== null) return
          transactionActions.setConfirmCandidate(null)
          transactionActions.setConfirmCashPlanningGoalId('')
        }}
        cashPlanningOptions={cashPlanningOptions}
        selectedCashPlanningGoalId={transactionActions.confirmCashPlanningGoalId}
        onSelectedCashPlanningGoalIdChange={transactionActions.setConfirmCashPlanningGoalId}
        onConfirm={() => void transactionActions.handleConfirmTransaction()}
      />

      <ReimburseTransactionModal
        transaction={transactionActions.refundCandidate}
        isSubmitting={transactionActions.refundingId !== null}
        feedback={transactionActions.refundFeedback}
        onClose={() => {
          if (transactionActions.refundingId !== null) return
          transactionActions.setRefundCandidate(null)
          transactionActions.setRefundFeedback('')
        }}
        onConfirm={(options) => void transactionActions.handleConfirmRefundTransaction(options)}
      />

      <TransactionAllocationModal
        transaction={transactionActions.allocationCandidate}
        cashPlanningOptions={cashPlanningOptions}
        selectedCashPlanningGoalId={transactionActions.allocationCashPlanningGoalId}
        feedback={transactionActions.allocationFeedback}
        isLoading={transactionActions.isLoadingAllocation}
        isSaving={transactionActions.isSavingAllocation}
        onSelectedCashPlanningGoalIdChange={transactionActions.setAllocationCashPlanningGoalId}
        onClose={() => {
          if (transactionActions.isSavingAllocation) return
          transactionActions.setAllocationCandidate(null)
          transactionActions.setAllocationFeedback('')
        }}
        onSubmit={() => void transactionActions.handleSaveAllocation()}
      />

      <ExportReportModal
        open={reportExport.isExportModalOpen}
        form={reportExport.exportForm}
        yearOptions={reportExport.exportYearOptions}
        dayOptions={reportExport.exportDayOptions}
        byConfirmation={filters.byConfirmation}
        forecastCount={reportExport.forecasts.length}
        totalEntries={reportExport.exportTotalEntries}
        totalOutcomes={reportExport.exportTotalOutcomes}
        resultBalance={reportExport.exportResultBalance}
        feedback={reportExport.exportFeedback}
        isExporting={reportExport.isExporting}
        formatCurrency={formatCurrency}
        setForm={reportExport.setExportForm}
        onClose={() => {
          if (reportExport.isExporting) return
          reportExport.setIsExportModalOpen(false)
          reportExport.setExportFeedback('')
        }}
        onSubmit={() => void reportExport.handleExportReport()}
      />

      <CreateTransactionModal
        open={create.isCreateModalOpen}
        form={create.createForm}
        transactionSettings={transactionSettings}
        categoryOptions={categoryOptions}
        cashPlanningOptions={cashPlanningOptions}
        feedback={create.createFeedback}
        isCreating={create.isCreating}
        auditLockCutoffDate={auditLockCutoffDate}
        setForm={create.setCreateForm}
        onClose={() => {
          if (create.isCreating) return
          create.setIsCreateModalOpen(false)
          create.setCreateFeedback('')
          categories.setNewCategoryName('')
        }}
        onSubmit={() => void create.handleCreateSubmit()}
      />

      <CategoryManagerModal
        open={categories.isCategoryModalOpen}
        categoryType={categories.categoryType}
        categoryOptions={categoryOptions}
        isCreateOpen={categories.isCreateCategoryOpen}
        newCategoryName={categories.newCategoryName}
        editingCategoryId={categories.editingCategoryId}
        editingCategoryName={categories.editingCategoryName}
        feedback={categories.categoryFeedback}
        isSaving={categories.isSavingCategory}
        updatingId={categories.categoryUpdatingId}
        deletingId={categories.categoryDeletingId}
        onClose={() => {
          if (categories.categoryUpdatingId !== null || categories.categoryDeletingId !== null || categories.isSavingCategory) return
          categories.resetCategoryModal()
        }}
        onTypeChange={(type) => {
          categories.setCategoryType(type)
          categories.setIsCreateCategoryOpen(false)
          categories.setEditingCategoryId(null)
          categories.setEditingCategoryName('')
          categories.setCategoryFeedback('')
        }}
        onToggleCreate={() => {
          categories.setIsCreateCategoryOpen((prev) => !prev)
          categories.setCategoryFeedback('')
        }}
        onNewCategoryNameChange={categories.setNewCategoryName}
        onCreateCategory={() => void categories.handleCreateCategory(categories.categoryType)}
        onStartEdit={(item) => {
          categories.setEditingCategoryId(item.id)
          categories.setEditingCategoryName(item.name)
        }}
        onCancelEdit={() => {
          categories.setEditingCategoryId(null)
          categories.setEditingCategoryName('')
        }}
        onEditingNameChange={categories.setEditingCategoryName}
        onUpdateCategory={(categoryId) => void categories.handleUpdateCategory(categoryId)}
        onDeleteCategory={(categoryId) => void categories.handleDeleteCategory(categoryId)}
      />
    </PageTemplate>
  )
}
