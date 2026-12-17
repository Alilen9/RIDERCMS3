import React, { useState, useEffect, useMemo, useCallback } from 'react';

import toast from 'react-hot-toast';

import { QRCodeCanvas } from 'qrcode.react';

import { Booth } from '@/types';

import { getBooths, deleteBooth, getBoothStatus, AdminBoothStatus, sendSlotCommand, SlotCommand, resetBoothSlots, getResetBlockers, deleteBoothSlot, updateSlotStatus, reconcileSlotDeposit, withdrawRentalBattery, convertExistingBatteryToRental } from '../../../services/adminService';

import ConfirmationModal from '../ConfirmationModal';

import BoothListView from './BoothListView';

import BoothDetailView from './BoothDetailView';
import AddRentalBatteryPage, { type ExistingBatteryConversion } from '../rental/AddRentalBatteryPage';



interface BoothManagementProps {

  onNavigate: (section: 'addBooth' | 'editBooth', data?: any) => void;

  initialDetailBooth?: Booth | null;

  onDetailViewClose?: () => void;

  onManualWithdraw?: (slotIdentifier: string, boothUid: string) => void;

}



// Helper function to format time ago

const formatTimeAgo = (timestamp: string | Date | undefined | null): string => {

  if (!timestamp) return 'N/A';

  const date = timestamp instanceof Date ? timestamp : new Date(timestamp);

  const now = new Date();

  const seconds = Math.floor((now.getTime() - date.getTime()) / 1000);



  if (seconds < 60) return `${seconds}s ago`;

  const minutes = Math.floor(seconds / 60);

  if (minutes < 60) return `${minutes}m ago`;

  const hours = Math.floor(minutes / 60);

  if (hours < 24) return `${hours}h ago`;

  const days = Math.floor(hours / 24);

  return `${days}d ago`;

};



// Helper function to get slot status display (text and classes)

const getSlotStatusDisplay = (status: string | null | undefined) => {

  let classes = '';

  let text = status?.replace(/_/g, ' ') || 'UNKNOWN';



  switch (status) {

    case 'available':

      classes = 'bg-gray-700 text-gray-400';

      break;

    case 'charging':

      classes = 'bg-blue-900 text-blue-400';

      break;

    case 'faulty':

      classes = 'bg-red-900 text-red-500';

      break;

    default:

      classes = 'bg-emerald-900 text-emerald-400'; // Default for 'occupied' or other statuses

  }

  return { classes, text };

};



const BoothManagement: React.FC<BoothManagementProps> = ({ onNavigate, initialDetailBooth, onDetailViewClose, onManualWithdraw }) => {

  const [booths, setBooths] = useState<Booth[]>([]);

  const [boothStatuses, setBoothStatuses] = useState<AdminBoothStatus[]>([]);

  const [boothForDetails, setBoothForDetails] = useState<Booth | null>(null);

  const [showStationDetail, setShowStationDetail] = useState(false);
  const [rentalConversion, setRentalConversion] = useState<ExistingBatteryConversion | null>(null);

  const [loading, setLoading] = useState(true);

  const [boothForQrCode, setBoothForQrCode] = useState<Booth | null>(null);

  const [boothViewMode, setBoothViewMode] = useState<'list' | 'grid'>('list');

  const [error, setError] = useState<string>('');

  const [searchTerm, setSearchTerm] = useState('');

  const [statusFilter, setStatusFilter] = useState('all');

  const [pendingCommands, setPendingCommands] = useState<Record<string, string | null>>({});

  const [lastStatusFetchAt, setLastStatusFetchAt] = useState<Date | null>(null);

  const [modalState, setModalState] = useState<{

    isOpen: boolean;

    title: string;

    message: string;

    onConfirm: () => void;

    isDestructive?: boolean;

  }>({ isOpen: false, title: '', message: '', onConfirm: () => { }, isDestructive: false });





  useEffect(() => {

    fetchBooths();

    fetchBoothStatuses();

  }, []);



  useEffect(() => {

    if (initialDetailBooth) {

      handleViewDetailsClick(initialDetailBooth);

      onDetailViewClose?.(); // Clear the prop in the parent

    }

  }, [initialDetailBooth]);



  // This effect ensures that the detailed view is always showing the freshest data.

  // When the main `booths` array is refetched after an update, this will find the

  // corresponding updated booth object and update the `boothForDetails` state,

  // triggering a re-render of the BoothDetailView with the new props.

  useEffect(() => {

    if (boothForDetails) {

      setBoothForDetails(prevDetails => booths.find(b => b.booth_uid === prevDetails?.booth_uid) || null);

    }

  }, [booths]);



  const fetchBooths = async () => {

    setLoading(true);

    setError('');

    try {

      const response = await getBooths();

      setBooths(response.booths);

      //      console.log('Fetched booths:', response.booths);

    } catch (err) {

      setError('Failed to fetch booths. Please try again.');

    } finally {

      setLoading(false);

    }

  };



  // Refresh the booth list without the loading spinner / error banner, so the periodic
  // poll keeps slot owners and statuses current (it used to load once and go stale).
  const refreshBoothsSilently = useCallback(async () => {
    try {
      const response = await getBooths();
      setBooths(response.booths);
    } catch (err) {
      console.error('Silent booth list refresh failed:', err);
    }
  }, []);

  const fetchBoothStatuses = useCallback(async () => {

    try {

      const statuses = await getBoothStatus();

      //console.log('DEBUG: Fetched Booth Statuses:', statuses);

      setBoothStatuses(statuses);

      setLastStatusFetchAt(new Date());

    } catch (err) {

      console.error('Failed to fetch booth statuses:', err);

      toast.error('Could not retrieve live station statuses. Displaying cached data only.', { duration: 5000 });

    }

  }, []);



  // Riders can lock the door at any time after opening it (no limit). While any slot has
  // a deposit in progress, refresh every 8s so the name/relay appear promptly.
  const hasDepositInProgress = boothStatuses.some((b) =>
    b.slots?.some((s) => s.depositInProgress)
  );

  useEffect(() => {

    // Periodic refresh for booth statuses: 30s normally, 8s while a deposit is in progress

    const statusRefreshInterval = setInterval(() => {

      fetchBoothStatuses();

      void refreshBoothsSilently();

    }, hasDepositInProgress ? 8000 : 30000);



    return () => clearInterval(statusRefreshInterval);

  }, [fetchBoothStatuses, refreshBoothsSilently, hasDepositInProgress]);



  const handleViewDetailsClick = (booth: Booth) => {

    setBoothForDetails(booth);

    setShowStationDetail(true);

  };



  const handleDeleteClick = (booth: Booth) => {

    handleShowConfirmation(

      async () => {

        const loadingToast = toast.loading('Deleting booth...');

        try {

          await deleteBooth(booth.booth_uid);

          toast.dismiss(loadingToast);

          toast.success('Booth deleted successfully!');

          setBooths(prev => prev.filter(b => b.booth_uid !== booth.booth_uid));

        } catch (error) {

          toast.dismiss(loadingToast);

          const errorMessage = (error as any)?.response?.data?.error || (error as Error).message;

          toast.error(errorMessage);

          console.error("Error deleting booth:", error);

        }

      },

      'Delete Booth',

      `Are you sure you want to permanently delete the booth "${booth.name}"? This action cannot be undone.`,

      true

    );

  };



  /**
   * Resets slots, asking the admin to confirm when the server reports a rider has a
   * deposit in progress or a battery in the slot. Returns false if the admin declines.
   */
  const resetWithConfirmation = async (boothUid: string, slotIdentifier?: string): Promise<boolean> => {
    try {
      await resetBoothSlots(boothUid, slotIdentifier);
      return true;
    } catch (error) {
      const blockers = getResetBlockers(error);
      if (!blockers) throw error;

      const details = blockers
        .map((b) =>
          `• ${b.slotIdentifier}: ${
            b.reason === 'deposit_in_progress'
              ? 'rider opened the door and has not locked it yet (no time limit)'
              : 'a rider\'s battery is in the slot'
          }${b.userName ? ` (${b.userName})` : ''}`
        )
        .join('\n');

      const confirmed = window.confirm(
        `Resetting will fail the active session and free the slot while a battery may still be inside:\n\n${details}\n\nReset anyway?`
      );
      if (!confirmed) return false;

      await resetBoothSlots(boothUid, slotIdentifier, true);
      return true;
    }
  };

  const handleResetSlots = async (boothToReset: Booth) => {



    const loadingToast = toast.loading(`Resetting all slots for ${boothToReset.name}...`);

    try {

      const done = await resetWithConfirmation(boothToReset.booth_uid);

      toast.dismiss(loadingToast);

      if (!done) {

        toast('Reset cancelled.');

        return;

      }

      toast.success('All slots have been reset successfully!');

      fetchBoothStatuses();

    } catch (error) {

      toast.dismiss(loadingToast);

      const errorMessage = (error as any)?.response?.data?.error || (error as Error).message;

      toast.error(`Failed to reset slots: ${errorMessage}`);

    }

  };



  const handleResetSlot = async (booth: Booth, slotIdentifier: string) => {

    const loadingToast = toast.loading(`Resetting slot ${slotIdentifier}...`);

    try {

      const done = await resetWithConfirmation(booth.booth_uid, slotIdentifier);

      toast.dismiss(loadingToast);

      if (!done) {

        toast('Reset cancelled.');

        return;

      }

      toast.success(`Slot ${slotIdentifier} has been reset successfully!`);

      fetchBoothStatuses();

    } catch (error) {

      toast.dismiss(loadingToast);

      const errorMessage = (error as any)?.response?.data?.error || (error as Error).message;

      toast.error(`Failed to reset slot: ${errorMessage}`);

    }

  };



  const handleDeleteSlot = (booth: Booth, slotIdentifier: string) => {

    const promise = deleteBoothSlot(booth.booth_uid, slotIdentifier);



    toast.promise(promise, {

      loading: `Deleting slot ${slotIdentifier}...`,

      success: () => {

        fetchBoothStatuses();

        return `Slot ${slotIdentifier} deleted successfully!`;

      },

      error: (err: any) => err.response?.data?.error || 'Failed to delete slot.',

    });

  };



  const handleUpdateSlotStatus = async (boothUid: string, slotIdentifier: string, status: 'available' | 'disabled') => {

    const loadingToast = toast.loading(`Setting slot to ${status}...`);

    console.log(`DEBUG: Updating slot status for booth ${boothUid}, slot ${slotIdentifier} to ${status}`);

    try {

      await updateSlotStatus(boothUid, slotIdentifier, status);

      toast.success(`Slot successfully set to ${status}.`, { id: loadingToast });



      // Refresh both administrative and live data after the update is successful.

      Promise.all([fetchBooths(), fetchBoothStatuses()]);



    } catch (err) {

      const errorMessage = (err as any)?.response?.data?.error || `Failed to update slot status.`;

      toast.error(errorMessage, { id: loadingToast });

      console.error("Error updating slot status:", err);

    }

  };



  const handleShowConfirmation = (action: () => void, title: string, message: string, isDestructive = false) => {

    setModalState({

      isOpen: true,

      title,

      message,

      onConfirm: () => {

        action();

        closeConfirmationModal();

      },

      isDestructive,

    });

  };



  const closeConfirmationModal = () => {

    setModalState({ isOpen: false, title: '', message: '', onConfirm: () => { } });

  };





  const handleSendCommand = async (slotIdentifier: string, command: SlotCommand) => {

    if (!boothForDetails) return;



    // Intercept 'enableSlot' and redirect to the correct handler

    if ('enableSlot' in command) {

      handleUpdateSlotStatus(boothForDetails.booth_uid, slotIdentifier, 'available');

      return;

    }



    const commandName = Object.keys(command)[0];

    setPendingCommands(prev => ({ ...prev, [slotIdentifier]: commandName }));



    const getCommandMessage = (cmd: SlotCommand, type: 'loading' | 'success' | 'error') => {

      const commandName = Object.keys(cmd)[0];

      const messages = {

        forceLock: { loading: 'Locking slot...', success: 'Slot locked successfully!', error: 'Failed to lock slot' },

        forceUnlock: { loading: 'Unlocking slot...', success: 'Slot unlocked successfully!', error: 'Failed to unlock slot' },

        startCharging: { loading: 'Starting charging...', success: 'Charging started!', error: 'Failed to start charging' },

        stopCharging: { loading: 'Stopping charging...', success: 'Charging stopped!', error: 'Failed to stop charging' },

      };



      const defaultMessages = {

        loading: 'Sending command...',

        success: 'Command sent successfully!',

        error: 'Failed to send command',

      };



      return (messages[commandName as keyof typeof messages] || defaultMessages)[type];

    };



    const loadingMessage = getCommandMessage(command, 'loading');

    const loadingToast = toast.loading(loadingMessage);



    try {

      const commandResponse = await sendSlotCommand(boothForDetails.booth_uid, slotIdentifier, command);

      console.log(`DEBUG: Response from sending command '${Object.keys(command)[0]}' to slot ${slotIdentifier}:`, commandResponse);



      toast.dismiss(loadingToast);

      toast.success(getCommandMessage(command, 'success'));



      // Add a small delay to allow hardware to report back, then refresh status

      setTimeout(async () => {

        const refreshToast = toast.loading('Refreshing status...');

        try {

          await fetchBoothStatuses();

        } finally {

          toast.dismiss(refreshToast);

          // Clear pending state for this slot only after refresh is complete

          setPendingCommands(prev => ({ ...prev, [slotIdentifier]: null }));

        }

      }, 2000); // Increased delay to give hardware more time

    } catch (error) {

      toast.dismiss(loadingToast);

      const errorMessage = (error as any)?.response?.data?.error || (error as Error).message;

      const errorPrefix = getCommandMessage(command, 'error');

      toast.error(`${errorPrefix}: ${errorMessage}`);

      // Clear pending state immediately on failure

      setPendingCommands(prev => ({ ...prev, [slotIdentifier]: null }));

    }

  };



  const handleReconcileDeposit = async (slotIdentifier: string) => {

    if (!boothForDetails) return;



    const loadingToast = toast.loading('Re-syncing deposit status...');

    try {

      const result = await reconcileSlotDeposit(boothForDetails.booth_uid, slotIdentifier);

      if (result.reconciled) {

        toast.success(`Deposit restored to '${result.newStatus}'.`, { id: loadingToast });

      } else {

        const reasonMessages: Record<string, string> = {

          no_failed_deposit: 'No failed deposit found to restore on this slot.',

          slot_empty: 'Slot is not occupied — nothing to re-sync.',

          slot_not_found: 'Slot not found.',

          already_resolved: 'Deposit is already resolved.',

        };

        toast(reasonMessages[result.reason] || `Deposit already up to date (${result.reason}).`, { id: loadingToast });

      }

      // Refresh both administrative and live data to reflect the corrected state.

      Promise.all([fetchBooths(), fetchBoothStatuses()]);

    } catch (error) {

      const errorMessage = (error as any)?.response?.data?.error || (error as Error).message;

      toast.error(`Failed to re-sync deposit: ${errorMessage}`, { id: loadingToast });

      console.error("Error reconciling deposit:", error);

    }

  };



  const handleWithdrawRentalBattery = async (slotIdentifier: string, batteryUid: string) => {

    const loadingToast = toast.loading(`Withdrawing rental battery ${batteryUid}...`);

    try {

      await withdrawRentalBattery(batteryUid, {

        reason: 'Removed from slot via booth management',

        notes: `Withdrawn directly from slot ${slotIdentifier}`,

      });

      toast.success(`Rental battery ${batteryUid} withdrawn.`, { id: loadingToast });

      // Refresh both administrative and live data so the slot shows as cleared.

      Promise.all([fetchBooths(), fetchBoothStatuses()]);

    } catch (error) {

      const errorMessage = (error as any)?.response?.data?.error || (error as Error).message;

      toast.error(`Failed to withdraw rental battery: ${errorMessage}`, { id: loadingToast });

      console.error('Error withdrawing rental battery:', error);

    }

  };



  const handleConvertExistingBattery = async (details: { batteryUid: string; boothUid: string; slotIdentifier: string; notes?: string; }) => {

    try {

      await convertExistingBatteryToRental(details);

    } catch (error) {

      const backendMessage = (error as any)?.response?.data?.error;

      throw new Error(backendMessage || (error as Error).message || 'Failed to convert battery to rental.');

    }

  };



  const handleDownloadQrCode = () => {

    if (!boothForQrCode) return;

    const canvas = document.getElementById('booth-qr-code') as HTMLCanvasElement;

    if (canvas) {

      const pngUrl = canvas

        .toDataURL('image/png')

        .replace('image/png', 'image/octet-stream');

      let downloadLink = document.createElement('a');

      downloadLink.href = pngUrl;

      downloadLink.download = `${boothForQrCode.name.replace(/\s+/g, '_')}_${boothForQrCode.booth_uid}.png`;

      document.body.appendChild(downloadLink);

      downloadLink.click();

      document.body.removeChild(downloadLink);

    }

  };



  const filteredBooths = useMemo(() => {

    return booths

      .filter(booth => {

        if (statusFilter === 'all') return true;

        return booth.status === statusFilter;

      })

      .filter(booth => {

        if (!searchTerm) return true;

        const lowercasedTerm = searchTerm.toLowerCase();

        return (

          booth.name.toLowerCase().includes(lowercasedTerm) ||

          booth.booth_uid.toLowerCase().includes(lowercasedTerm) ||

          booth.location_address.toLowerCase().includes(lowercasedTerm)

        );

      });

  }, [booths, searchTerm, statusFilter]);



  return (

    <div className="animate-fade-in">

      {!showStationDetail && !rentalConversion && (

        <>

          <div className="flex justify-between items-center mb-6 gap-4">

            <div>

              <h2 className="text-2xl font-bold">Stations & Booths</h2>

              <p className="text-sm text-gray-400">Manage all deployment locations.</p>

            </div>

            <div className="flex items-center gap-4">

              <div className="flex items-center bg-gray-800 border border-gray-700 rounded-lg p-1">

                <button onClick={() => setBoothViewMode('list')} className={`px-3 py-1 rounded-md text-sm font-semibold transition-colors ${boothViewMode === 'list' ? 'bg-gray-700 text-white' : 'text-gray-400 hover:text-white'}`}>List</button>

                <button onClick={() => setBoothViewMode('grid')} className={`px-3 py-1 rounded-md text-sm font-semibold transition-colors ${boothViewMode === 'grid' ? 'bg-gray-700 text-white' : 'text-gray-400 hover:text-white'}`}>Grid</button>

              </div>

              <button

                onClick={() => onNavigate('addBooth')}

                className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-lg font-bold text-sm"

              >

                + Add Booth

              </button>

            </div>

          </div>

          <div className="mb-6 flex gap-4">

            <input

              type="text"

              placeholder="Search by name, UID, or location..."

              value={searchTerm}

              onChange={(e) => setSearchTerm(e.target.value)}

              className="flex-grow bg-gray-800 border border-gray-700 rounded-lg px-4 py-2 text-sm focus:ring-2 focus:ring-indigo-500 focus:outline-none"

            />

            <div className="flex items-center bg-gray-800 border border-gray-700 rounded-lg p-1">

              <button onClick={() => setStatusFilter('all')} className={`px-3 py-1 rounded-md text-sm font-semibold transition-colors ${statusFilter === 'all' ? 'bg-gray-700 text-white' : 'text-gray-400 hover:text-white'}`}>All</button>

              <button onClick={() => setStatusFilter('online')} className={`px-3 py-1 rounded-md text-sm font-semibold transition-colors ${statusFilter === 'online' ? 'bg-gray-700 text-white' : 'text-gray-400 hover:text-white'}`}>Online</button>

              <button onClick={() => setStatusFilter('offline')} className={`px-3 py-1 rounded-md text-sm font-semibold transition-colors ${statusFilter === 'offline' ? 'bg-gray-700 text-white' : 'text-gray-400 hover:text-white'}`}>Offline</button>

            </div>

          </div>

        </>

      )}



      {rentalConversion ? (
        <AddRentalBatteryPage
          conversion={rentalConversion}
          onConvertExistingBattery={handleConvertExistingBattery}
          onBack={() => {
            setRentalConversion(null);
            void Promise.all([fetchBooths(), fetchBoothStatuses()]);
          }}
          onConversionComplete={async () => {
            await Promise.all([fetchBooths(), fetchBoothStatuses()]);
          }}
        />
      ) : showStationDetail && boothForDetails ? (

        <BoothDetailView

          booth={booths.find(b => b.booth_uid === boothForDetails.booth_uid) ?? boothForDetails}

          boothStatus={boothStatuses.find(bs => bs.boothUid === boothForDetails.booth_uid)}

          onBack={() => {

            setShowStationDetail(false);

            setBoothForDetails(null);

            onDetailViewClose?.();

          }}

          onSendCommand={handleSendCommand}

          onManualWithdraw={onManualWithdraw}

          onReconcileDeposit={handleReconcileDeposit}

          onWithdrawRental={handleWithdrawRentalBattery}
          onOpenRentalForm={(details) => {
            setRentalConversion(details);
          }}

          formatTimeAgo={formatTimeAgo}

          getSlotStatusDisplay={getSlotStatusDisplay}

          onRefreshStatus={fetchBoothStatuses}

          onResetSlots={() => handleResetSlots(boothForDetails)}

          onDeleteSlot={(slotIdentifier) => handleDeleteSlot(boothForDetails, slotIdentifier)}

          onResetSlot={(slotIdentifier) => handleResetSlot(boothForDetails, slotIdentifier)}

          pendingCommands={pendingCommands}

          onShowConfirmation={handleShowConfirmation}

          onUpdateSlotStatus={(slotIdentifier, status) => handleUpdateSlotStatus(boothForDetails.booth_uid, slotIdentifier, status)}

        />

      ) : (

        <BoothListView

          booths={filteredBooths} loading={loading} error={error} viewMode={boothViewMode}

          onViewDetails={handleViewDetailsClick}

          onEdit={(b) => onNavigate('editBooth', b)}

          onShowQrCode={setBoothForQrCode}

          onDelete={handleDeleteClick} />

      )}



      <ConfirmationModal

        isOpen={modalState.isOpen}

        title={modalState.title}

        message={modalState.message}

        onConfirm={modalState.onConfirm}

        onCancel={closeConfirmationModal}

        isDestructive={modalState.isDestructive}

        confirmButtonText={modalState.isDestructive ? 'Proceed' : 'Confirm'}

      />



      {boothForQrCode && (

        <div className="fixed inset-0 bg-black bg-opacity-70 flex items-center justify-center z-50 animate-fade-in-fast">

          <div className="bg-gray-800 rounded-xl border border-gray-700 p-8 text-center max-w-sm w-full">

            <div className="mb-4">

              <h3 className="text-xl font-bold text-white">Rider CMS</h3>

              <p className="text-sm text-gray-400">Scan to access booth</p>

            </div>

            <div className="bg-white p-4 rounded-lg inline-block relative">

              <QRCodeCanvas

                id="booth-qr-code"

                value={boothForQrCode.booth_uid}

                size={220}

                bgColor={"#ffffff"}

                fgColor={"#000000"}

                level={"H"} // High error correction for logo

                includeMargin={true}

                imageSettings={{

                  src: "/logo.png", // Make sure your logo is in the /public folder

                  height: 40,

                  width: 40,

                  excavate: true,

                }}

              />

            </div>

            <div className="mt-4">

              <p className="text-lg font-semibold text-white">{boothForQrCode.name}</p>

              <p className="text-xs text-gray-500 mt-1 font-mono">{boothForQrCode.booth_uid}</p>

            </div>



            <div className="mt-6 flex gap-4">

              <button

                onClick={() => setBoothForQrCode(null)}

                className="w-full bg-gray-700 hover:bg-gray-600 text-gray-300 px-4 py-2 rounded-lg font-bold text-sm"

              >

                Close

              </button>

              <button onClick={handleDownloadQrCode} className="w-full bg-cyan-600 hover:bg-cyan-700 text-white px-4 py-2 rounded-lg font-bold text-sm">

                Download PNG

              </button>

            </div>

          </div>

        </div>

      )}

    </div>

  );

};



export default BoothManagement;
