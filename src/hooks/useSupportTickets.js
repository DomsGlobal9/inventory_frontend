import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { api } from '../lib/api';
import { SHOP_TICKETS, ticketQuery, useSendMessage } from '../lib/supportChat';

export const useSupportTickets = () => {
  return useQuery({
    queryKey: ['support-tickets'],
    queryFn: async () => (await api.get('/support-tickets')).data
  });
};

export const useSupportTicket = (ticketId) => useQuery(ticketQuery(useQueryClient(), SHOP_TICKETS, '/support-tickets', ticketId));

export const useSendSupportMessage = (ticketId, authorName, onFail) =>
  useSendMessage({ key: SHOP_TICKETS, path: '/support-tickets', ticketId, author: { authorType: 'CLIENT', authorName }, onFail });

export const useCreateSupportTicket = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload) => (await api.post('/support-tickets', payload)).data,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['support-tickets'] });
      toast.success('Support ticket submitted');
    },
    onError: (error) => {
      toast.error(error?.message || 'Failed to submit ticket');
    }
  });
};
