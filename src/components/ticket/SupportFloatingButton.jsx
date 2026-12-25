import React, { useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAppSelector } from '@/store/hooks';
import {
  FaLifeRing,
  FaPlus,
  FaListUl,
  FaTimes,
  FaComments,
} from 'react-icons/fa';
import QuickReportModal from './QuickReportModal';
import chatAPI from '@/services/api/chatAPI';
import toast from 'react-hot-toast';

const SupportFloatingButton = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { isAuthenticated } = useAppSelector((state) => state.auth);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isOpeningSupportChat, setIsOpeningSupportChat] = useState(false);

  // Don't display on auth pages (login, forgot-password)
  const isAuthPage =
    location.pathname.startsWith('/login') ||
    location.pathname.startsWith('/develop/login') ||
    location.pathname.startsWith('/forgot-password') ||
    location.pathname.startsWith('/change-password');
  // It would cover the Send button there, and that page has its own "Chat with support"
  const isMessagesPage = location.pathname.startsWith('/messages');

  if (!isAuthenticated || isAuthPage || isMessagesPage) {
    return null;
  }

  const handleOpenSupportChat = async () => {
    setIsOpeningSupportChat(true);
    try {
      const response = await chatAPI.getOrCreateSupportConversation();
      const conversation = response?.data;
      if (!conversation?.id) {
        throw new Error('Could not open developer support chat');
      }
      setIsMenuOpen(false);
      if (conversation.supportRoute === 'administrators') {
        toast('No active Developer or IT Support account was found. Hospital administrators will monitor this chat until one is added.');
      }
      navigate(`/messages?conversationId=${encodeURIComponent(conversation.id)}`);
    } catch (error) {
      toast.error(
        error?.response?.data?.message ||
          error?.response?.data?.error ||
          error?.message ||
          'Could not open developer support chat'
      );
    } finally {
      setIsOpeningSupportChat(false);
    }
  };

  const menuItems = [
    { label: 'Report a problem', icon: FaPlus, onClick: () => { setIsMenuOpen(false); setIsModalOpen(true); } },
    {
      label: isOpeningSupportChat ? 'Opening chat...' : 'Chat with support',
      icon: FaComments,
      onClick: handleOpenSupportChat,
      disabled: isOpeningSupportChat,
    },
    { label: 'My tickets', icon: FaListUl, onClick: () => { setIsMenuOpen(false); navigate('/tickets'); } },
  ];

  return (
    <>
      {isMenuOpen && <div className="fixed inset-0 z-[79]" onClick={() => setIsMenuOpen(false)} aria-hidden="true" />}
      <div className="pointer-events-none fixed bottom-5 right-5 z-[80] flex flex-col items-end gap-2">
        {isMenuOpen && (
          <div className="pointer-events-auto w-56 rounded-xl border border-base-300 bg-base-100 p-1.5 shadow-lg">
            {menuItems.map(({ label, icon: Icon, onClick, disabled }) => (
              <button
                key={label}
                type="button"
                onClick={onClick}
                disabled={disabled}
                className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm transition-colors hover:bg-base-200 disabled:opacity-60"
              >
                <Icon className="text-base-content/60" />
                {label}
              </button>
            ))}
          </div>
        )}
        <button
          type="button"
          onClick={() => setIsMenuOpen(!isMenuOpen)}
          className="pointer-events-auto flex h-12 w-12 items-center justify-center rounded-full bg-primary text-xl text-primary-content shadow-lg transition-[filter] hover:brightness-95"
          title="Help"
          aria-label="Help"
          aria-expanded={isMenuOpen}
        >
          {isMenuOpen ? <FaTimes /> : <FaLifeRing />}
        </button>
      </div>

      <QuickReportModal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} />
    </>
  );
};

export default SupportFloatingButton;
