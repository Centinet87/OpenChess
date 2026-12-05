import type { ProfileView, StandingView } from '@openchess/contracts';
import { api } from '../../../shared/api/client';

export const ratingsApi = {
  standings: () => api.get<StandingView[]>('/club/ratings'),
  profile: (userId: string) => api.get<ProfileView>(`/club/ratings/${userId}`),
};
