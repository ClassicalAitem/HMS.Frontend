import React, { useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAppSelector } from '@/store/hooks';
import {
  FaLifeRing,
  FaPlus,
  FaListUl,
  FaTimes,
  FaComments,
  FaSpinner,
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
    location.pathname.startsWith('/forgot-password') ||
    location.pathname.startsWith('/change-password');

  if (!isAuthenticated || isAuthPage) {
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

  return (
    <>
      <div className="fixed bottom-5 right-5 z-[80] flex flex-col items-end gap-2 group pointer-events-none">
        
        {/* Expanded mini-menu */}
        {isMenuOpen && (
          <div className="flex flex-col items-end gap-2 mb-1 animate-fadeIn pointer-events-auto">
            <button
              onClick={() => {
                setIsMenuOpen(false);
                navigate('/tickets');
              }}
              className="flex items-center gap-2 px-3 py-2 rounded-xl bg-base-100 text-base-content border border-base-200 shadow-lg hover:bg-base-200 transition-all text-xs font-semibold"
            >
              <FaListUl className="w-3.5 h-3.5 text-primary" />
              <span>Support & Tickets Hub</span>
            </button>

            <button
              onClick={handleOpenSupportChat}
              disabled={isOpeningSupportChat}
              className="flex items-center gap-2 px-3 py-2 rounded-xl bg-base-100 text-base-content border border-base-200 shadow-lg hover:bg-base-200 transition-all text-xs font-semibold disabled:opacity-60"
            >
              {isOpeningSupportChat ? (
                <FaSpinner className="w-3.5 h-3.5 animate-spin text-primary" />
              ) : (
                <FaComments className="w-3.5 h-3.5 text-primary" />
              )}
              <span>{isOpeningSupportChat ? 'Opening support chat...' : 'Chat with Developer Support'}</span>
            </button>

            <button
              onClick={() => {
                setIsMenuOpen(false);
                setIsModalOpen(true);
              }}
              className="flex items-center gap-2 px-3 py-2 rounded-xl bg-primary text-primary-content shadow-lg hover:brightness-110 transition-all text-xs font-bold"
            >
              <FaPlus className="w-3.5 h-3.5" />
              <span>Report Issue Now</span>
            </button>
          </div>
        )}

        {/* Floating Trigger Button */}
        <div className="flex items-center gap-2 pointer-events-auto">
          {/* Quick hover pill */}
          <span className="hidden sm:inline-block px-2.5 py-1 rounded-lg bg-base-100 border border-base-200 text-xs font-medium text-base-content shadow-md opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">
            Report Issue / Tickets
          </span>

          <button
            onClick={() => setIsMenuOpen(!isMenuOpen)}
            className="relative flex items-center justify-center w-12 h-12 rounded-full bg-gradient-to-tr from-primary to-primary/80 text-primary-content shadow-xl hover:scale-105 active:scale-95 transition-all duration-200 focus:outline-hidden ring-4 ring-primary/20"
            title="Help & Issue Reporting"
            aria-label="Help & Issue Reporting"
          >
            {isMenuOpen ? (
              <FaTimes className="w-5 h-5 transition-transform rotate-90" />
            ) : (
              <FaLifeRing className="w-5 h-5 animate-pulse" />
            )}

          </button>
        </div>

      </div>

      {/* Quick Report Modal */}
      <QuickReportModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
      />
    </>
  );
};

export default SupportFloatingButton;

