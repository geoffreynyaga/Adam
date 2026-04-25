from django.urls import path

from .capture_views import TransactionCaptureConfirmView, TransactionCapturePreviewView, TransactionCaptureView
from .views import (
    CloseCycleView,
    CommitmentDetailView,
    CommitmentListView,
    CurrentCycleView,
    DebtDetailView,
    DebtListView,
    EnvelopeDetailView,
    EnvelopeListView,
    FinanceAnalysisListView,
    FinanceAnalysisRetryView,
    FinanceGoalListView,
    FinanceSettingsView,
    IncomeSourceDetailView,
    IncomeSourceListView,
    InterContextTransferListView,
    PinSetView,
    PinStatusView,
    PinUnlockView,
    PreSpentCancelView,
    PreSpentHonourView,
    PreSpentListView,
    RegulationSubstituteListView,
    RunwayTodayView,
    SocialContextDetailView,
    SocialContextListView,
    SocialContextSeedDefaultsView,
    StatementUploadView,
    TransactionDeleteView,
    TransactionListView,
)

urlpatterns = [
    path('pin/status/', PinStatusView.as_view(), name='finance-pin-status'),
    path('pin/unlock/', PinUnlockView.as_view(), name='finance-pin-unlock'),
    path('pin/set/', PinSetView.as_view(), name='finance-pin-set'),

    path('settings/', FinanceSettingsView.as_view(), name='finance-settings'),

    path('cycles/current/', CurrentCycleView.as_view(), name='finance-cycle-current'),
    path('cycles/close/', CloseCycleView.as_view(), name='finance-cycle-close'),

    path('envelopes/', EnvelopeListView.as_view(), name='finance-envelopes'),
    path('envelopes/<int:pk>/', EnvelopeDetailView.as_view(), name='finance-envelope-detail'),

    path('commitments/', CommitmentListView.as_view(), name='finance-commitments'),
    path('commitments/<int:pk>/', CommitmentDetailView.as_view(), name='finance-commitment-detail'),

    path('income-sources/', IncomeSourceListView.as_view(), name='finance-income-sources'),
    path('income-sources/<int:pk>/', IncomeSourceDetailView.as_view(), name='finance-income-source-detail'),

    path('social-contexts/', SocialContextListView.as_view(), name='finance-social-contexts'),
    path('social-contexts/<int:pk>/', SocialContextDetailView.as_view(), name='finance-social-context-detail'),
    path('social-contexts/seed-defaults/', SocialContextSeedDefaultsView.as_view(), name='finance-social-context-seed-defaults'),

    path('transactions/capture/', TransactionCaptureView.as_view(), name='finance-transaction-capture'),
    path('transactions/capture/preview/', TransactionCapturePreviewView.as_view(), name='finance-transaction-capture-preview'),
    path('transactions/capture/confirm/', TransactionCaptureConfirmView.as_view(), name='finance-transaction-capture-confirm'),
    path('transactions/', TransactionListView.as_view(), name='finance-transactions'),
    path('transactions/<int:pk>/', TransactionDeleteView.as_view(), name='finance-transaction-delete'),

    path('debts/', DebtListView.as_view(), name='finance-debts'),
    path('debts/<int:pk>/', DebtDetailView.as_view(), name='finance-debt-detail'),

    path('prespent/', PreSpentListView.as_view(), name='finance-prespent'),
    path('prespent/<int:pk>/honour/', PreSpentHonourView.as_view(), name='finance-prespent-honour'),
    path('prespent/<int:pk>/cancel/', PreSpentCancelView.as_view(), name='finance-prespent-cancel'),

    path('runway/today/', RunwayTodayView.as_view(), name='finance-runway-today'),

    path('substitutes/', RegulationSubstituteListView.as_view(), name='finance-substitutes'),

    path('statements/upload/', StatementUploadView.as_view(), name='finance-statement-upload'),

    path('goals/', FinanceGoalListView.as_view(), name='finance-goals'),

    path('transfers/', InterContextTransferListView.as_view(), name='finance-transfers'),

    path('analyses/', FinanceAnalysisListView.as_view(), name='finance-analyses'),
    path('analyses/<int:pk>/retry/', FinanceAnalysisRetryView.as_view(), name='finance-analysis-retry'),
]
