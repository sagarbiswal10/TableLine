import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChefHat } from 'lucide-react';
import { KitchenLayout } from '../../layouts/KitchenLayout';
import { ROUTES } from '../../constants/routes';
import { useActiveRestaurant } from '../../hooks/useActiveRestaurant';
import { useAuth } from '../../hooks/useAuth';
import { useKitchenOrders } from '../../hooks/useKitchenOrders';
import { usePermissions } from '../../hooks/usePermissions';
import { useRestaurantSettings } from '../../hooks/useRestaurantSettings';
import { useToast } from '../../hooks/useToast';
import { orderService } from '../../services/orderService';
import type { Order } from '../../types/models';
import { PreparationTimeDialog } from '../../components/admin/PreparationTimeDialog';
import { PrintableOrderTicket } from '../../components/admin/PrintableOrderTicket';
import { RejectOrderDialog } from '../../components/admin/RejectOrderDialog';
import { KitchenBoard } from '../../components/kitchen/KitchenBoard';
import { KitchenSettings } from '../../components/kitchen/KitchenSettings';
import { ButtonLink, EmptyState, ErrorState, Loader } from '../../components/ui';

export function KitchenDisplayPage() {
  const { user } = useAuth();
  const { restaurantId, restaurant, membership, loading: restaurantLoading } =
    useActiveRestaurant();
  const { can } = usePermissions();
  const { toggleOrderingPaused, saving: pausingOrdering } = useRestaurantSettings();
  const toast = useToast();

  const {
    orders,
    loading,
    error,
    soundEnabled,
    setSoundEnabled,
    sortOrder,
    setSortOrder,
    newOrderCount,
    latestNewOrderNumber,
    dismissNewOrderAlert,
  } = useKitchenOrders(restaurantId);

  const [isFullScreen, setIsFullScreen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [prepDialog, setPrepDialog] = useState<{
    mode: 'start' | 'adjust';
    order: Order;
  } | null>(null);
  const [rejectTarget, setRejectTarget] = useState<Order | null>(null);
  const [printOrder, setPrintOrder] = useState<Order | null>(null);

  const [busyOrderIds, setBusyOrderIds] = useState<Set<string>>(() => new Set());
  const busyRef = useRef<Set<string>>(new Set());

  const actor = useMemo(
    () => (user && membership ? { uid: user.uid, role: membership.role } : null),
    [user, membership]
  );

  // Sync browser Fullscreen API escape events cleanly back to UI state
  useEffect(() => {
    const handleFsChange = () => {
      if (!document.fullscreenElement) {
        setIsFullScreen(false);
      }
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, []);

  const handleToggleFullScreen = useCallback(() => {
    setIsFullScreen((prev) => {
      const next = !prev;
      if (next) {
        if (document.documentElement.requestFullscreen) {
          void document.documentElement.requestFullscreen().catch(() => {
            // Browser/iframe blocked native fullscreen — UI full-screen mode still works cleanly
          });
        }
      } else if (document.fullscreenElement && document.exitFullscreen) {
        void document.exitFullscreen().catch(() => {});
      }
      return next;
    });
  }, []);

  // Trigger native browser print after kitchen ticket renders
  useEffect(() => {
    if (!printOrder) return;
    const id = window.setTimeout(() => window.print(), 80);
    const handleAfterPrint = () => setPrintOrder(null);
    window.addEventListener('afterprint', handleAfterPrint);
    return () => {
      window.clearTimeout(id);
      window.removeEventListener('afterprint', handleAfterPrint);
    };
  }, [printOrder]);

  const runAction = useCallback(
    async (
      order: Order,
      action: () => Promise<void>,
      successTitle: string,
      successDesc?: string
    ): Promise<boolean> => {
      if (busyRef.current.has(order.id)) return false;
      busyRef.current.add(order.id);
      setBusyOrderIds(new Set(busyRef.current));
      try {
        await action();
        toast.success(successTitle, successDesc);
        return true;
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Unable to update order. Check your connection.';
        toast.error('Unable to update order', msg);
        return false;
      } finally {
        busyRef.current.delete(order.id);
        setBusyOrderIds(new Set(busyRef.current));
      }
    },
    [toast]
  );

  const handleAccept = useCallback(
    (order: Order) => {
      if (!restaurantId || !actor) return;
      void runAction(
        order,
        () => orderService.acceptOrder(restaurantId, order, actor),
        'Order accepted',
        `Order ${order.orderNumber} ready to start cooking.`
      );
    },
    [restaurantId, actor, runAction]
  );

  const handleConfirmReject = useCallback(
    async (options: { reason?: string; note?: string }) => {
      if (!restaurantId || !actor || !rejectTarget) return;
      const target = rejectTarget;
      const ok = await runAction(
        target,
        () => orderService.rejectOrder(restaurantId, target, actor, options),
        'Order rejected',
        `Order ${target.orderNumber} cancelled.`
      );
      if (ok) setRejectTarget(null);
    },
    [restaurantId, actor, rejectTarget, runAction]
  );

  const handleConfirmStartPreparing = useCallback(
    async (minutes: number) => {
      if (!restaurantId || !actor || !prepDialog) return;
      const target = prepDialog.order;
      const ok = await runAction(
        target,
        () => orderService.startPreparing(restaurantId, target, minutes, actor),
        'Order started',
        `${target.orderNumber} timer started for ${minutes} min.`
      );
      if (ok) setPrepDialog(null);
    },
    [restaurantId, actor, prepDialog, runAction]
  );

  const handleQuickExtend = useCallback(
    (order: Order, extraMinutes: number) => {
      if (!restaurantId || !actor) return;
      void runAction(
        order,
        () =>
          orderService.adjustPreparationTime(
            restaurantId,
            order,
            { mode: 'EXTEND', minutes: extraMinutes },
            actor
          ),
        'Preparation time updated',
        `Added +${extraMinutes} min to ${order.orderNumber}.`
      );
    },
    [restaurantId, actor, runAction]
  );

  const handleConfirmAdjustTime = useCallback(
    async (adjustment: { mode: 'EXTEND' | 'SET'; minutes: number }) => {
      if (!restaurantId || !actor || !prepDialog) return;
      const target = prepDialog.order;
      const ok = await runAction(
        target,
        () => orderService.adjustPreparationTime(restaurantId, target, adjustment, actor),
        'Preparation time updated',
        `Live countdown updated for ${target.orderNumber}.`
      );
      if (ok) setPrepDialog(null);
    },
    [restaurantId, actor, prepDialog, runAction]
  );

  const handleMarkReady = useCallback(
    (order: Order) => {
      if (!restaurantId || !actor) return;
      void runAction(
        order,
        () => orderService.markReady(restaurantId, order, actor),
        'Order marked ready',
        `Order ${order.orderNumber} is ready for service.`
      );
    },
    [restaurantId, actor, runAction]
  );

  const handleComplete = useCallback(
    (order: Order) => {
      if (!restaurantId || !actor) return;
      void runAction(
        order,
        () => orderService.completeOrder(restaurantId, order, actor),
        'Order completed',
        `Order ${order.orderNumber} cleared from active display.`
      );
    },
    [restaurantId, actor, runAction]
  );

  const orderingPaused = Boolean(restaurant?.orderingSettings?.orderingPaused);
  const handleToggleKitchenPause = useCallback(async () => {
    try {
      const nextPaused = !orderingPaused;
      await toggleOrderingPaused(nextPaused, nextPaused ? 'Kitchen busy' : '');
      if (nextPaused) {
        toast.info('Ordering paused', 'Incoming customer orders are paused from Kitchen Display.');
      } else {
        toast.success('Ordering resumed', 'Customers can place orders again.');
      }
    } catch (err) {
      toast.error(
        'Could not update ordering status',
        err instanceof Error ? err.message : 'Please try again.'
      );
    }
  }, [orderingPaused, toggleOrderingPaused, toast]);

  return (
    <>
      <div className="no-print">
        <KitchenLayout fullScreen={isFullScreen}>
          {restaurantLoading ? (
            <div className="py-16">
              <Loader label="Connecting to Kitchen Display…" />
            </div>
          ) : !restaurantId || !restaurant ? (
            <div className="py-12">
              <EmptyState
                icon={<ChefHat className="h-6 w-6" />}
                title="No active restaurant"
                description="Join or create a restaurant workspace to open its live Kitchen Display System."
                action={<ButtonLink to={ROUTES.ONBOARDING}>Create Restaurant</ButtonLink>}
              />
            </div>
          ) : error ? (
            <ErrorState title="Kitchen sync interrupted" message={error} tone="dark" />
          ) : loading ? (
            <div className="py-16">
              <Loader label="Syncing live kitchen tickets…" />
            </div>
          ) : (
            <KitchenBoard
              restaurantName={restaurant.name}
              orders={orders}
              busyOrderIds={busyOrderIds}
              soundEnabled={soundEnabled}
              onToggleSound={() => setSoundEnabled(!soundEnabled)}
              sortOrder={sortOrder}
              onToggleSortOrder={() =>
                setSortOrder(sortOrder === 'oldest' ? 'newest' : 'oldest')
              }
              isFullScreen={isFullScreen}
              onToggleFullScreen={handleToggleFullScreen}
              onOpenSettings={() => setSettingsOpen(true)}
              newOrderCount={newOrderCount}
              latestNewOrderNumber={latestNewOrderNumber}
              onDismissNewOrderAlert={dismissNewOrderAlert}
              onAccept={handleAccept}
              onReject={(order) => setRejectTarget(order)}
              onStartPreparing={(order) => setPrepDialog({ mode: 'start', order })}
              onQuickExtend={handleQuickExtend}
              onAdjustTime={(order) => setPrepDialog({ mode: 'adjust', order })}
              onMarkReady={handleMarkReady}
              onComplete={handleComplete}
              onPrintTicket={(order) => setPrintOrder(order)}
              canPauseOrdering={can('pause_ordering')}
              orderingPaused={orderingPaused}
              pausingOrdering={pausingOrdering}
              onToggleOrderingPause={() => void handleToggleKitchenPause()}
            />
          )}
        </KitchenLayout>
      </div>

      {/* Modals */}
      <KitchenSettings
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        soundEnabled={soundEnabled}
        onToggleSound={setSoundEnabled}
        sortOrder={sortOrder}
        onChangeSortOrder={setSortOrder}
      />

      <PreparationTimeDialog
        open={Boolean(prepDialog)}
        mode={prepDialog?.mode ?? 'start'}
        order={prepDialog?.order ?? null}
        loading={prepDialog ? busyOrderIds.has(prepDialog.order.id) : false}
        onClose={() => setPrepDialog(null)}
        onConfirmStart={handleConfirmStartPreparing}
        onConfirmAdjust={handleConfirmAdjustTime}
      />

      <RejectOrderDialog
        open={Boolean(rejectTarget)}
        order={rejectTarget}
        loading={rejectTarget ? busyOrderIds.has(rejectTarget.id) : false}
        onClose={() => setRejectTarget(null)}
        onConfirm={handleConfirmReject}
      />

      <PrintableOrderTicket
        order={printOrder}
        restaurantName={restaurant?.name ?? 'Kitchen'}
        mode="kitchen"
      />
    </>
  );
}
