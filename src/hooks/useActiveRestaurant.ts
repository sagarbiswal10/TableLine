import { useAuth } from './useAuth';

export function useActiveRestaurant() {
  const {
    memberships,
    membershipsLoading,
    activeRestaurantId,
    activeMembership,
    activeRestaurant,
    restaurantLoading,
    selectRestaurant,
    refreshMemberships,
  } = useAuth();

  return {
    memberships,
    membershipsLoading,
    restaurantId: activeRestaurantId,
    membership: activeMembership,
    restaurant: activeRestaurant,
    loading: membershipsLoading || restaurantLoading,
    selectRestaurant,
    refreshMemberships,
  };
}
