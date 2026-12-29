import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { DeliveryService } from '../../services/delivery';
import { SocketService } from '../../services/socket.service';
import { Subscription } from 'rxjs';
import Swal from 'sweetalert2';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.css',
})
export class Dashboard implements OnInit, OnDestroy {
  // 1. Data Properties
  activeTab: 'deliveries' | 'pickups' = 'deliveries';
  tasks: any[] = [];
  pickupTasks: any[] = [];
  stats: any = { delivered_count: 0, cash_collected: 0, online_collected: 0 };
  isLoading = true;
  agentName = '';
  isSidebarOpen = false;
  private socketSubscriptions: Subscription[] = [];
  private autoRefreshTimer: any = null;

  constructor(
    private deliveryService: DeliveryService, 
    private router: Router,
    private socketService: SocketService
  ) {}

  ngOnInit(): void {
    const agentData = JSON.parse(localStorage.getItem('agent_data') || '{}');
    this.agentName = agentData.name || 'Agent';
    this.loadAllData();
    this.setupSocketListeners();
    this.startAutoRefresh();
  }

  setPaymentMode(order: any, mode: 'COD' | 'ONLINE') {
    order.finalMode = mode;
  }

  getCheckoutUrl(order: any): string {
    return `https://newapi.earn24.in/api/delivery-app/orders/${order.id}/payu-checkout`;
  }

  getQrCodeUrl(order: any): string {
    const checkoutUrl = this.getCheckoutUrl(order);
    return `https://api.qrserver.com/v1/create-qr-code/?size=240x240&data=${encodeURIComponent(checkoutUrl)}`;
  }

  checkPaymentStatus(order: any) {
    order.checkingStatus = true;
    this.deliveryService.getOrderPaymentStatus(order.id).subscribe({
      next: (res) => {
        order.checkingStatus = false;
        if (res.status && res.isPaid) {
          order.is_paid = 1;
          order.payment_status = 'PAID';
          order.payment_method = res.paymentMethod || 'PAYU';
          order.finalMode = 'ONLINE';
          Swal.fire({
            icon: 'success',
            title: 'Payment Verified! ✅',
            text: `₹${res.amount} received via PayU Gateway. You can now complete the delivery.`,
            confirmButtonColor: '#16a34a'
          });
        } else {
          Swal.fire({
            icon: 'info',
            title: 'Payment Pending',
            text: 'Customer has not completed the PayU payment yet. Please ask them to complete it or pay via Cash.',
            confirmButtonColor: '#2563eb'
          });
        }
      },
      error: (err) => {
        order.checkingStatus = false;
        console.error('Error checking payment status:', err);
        Swal.fire({
          icon: 'error',
          title: 'Status Check Failed',
          text: 'Unable to check status. Please check your network.'
        });
      }
    });
  }

  shareWhatsAppLink(order: any) {
    const url = this.getCheckoutUrl(order);
    const amount = Number(order.collectable_amount || order.total_amount || 0).toFixed(2);
    const orderNo = order.order_number || order.id;
    const phone = (order.customer_phone || order.phone || '').replace(/[^0-9]/g, '');
    const text = encodeURIComponent(
      `Hello! Here is your Earn24 payment link of ₹${amount} for Order #${orderNo}: ${url}\n\nYou can pay securely using Google Pay, PhonePe, Paytm, BHIM UPI, NetBanking or Cards.`
    );
    const waUrl = phone && phone.length >= 10 
      ? `https://wa.me/91${phone.slice(-10)}?text=${text}` 
      : `https://wa.me/?text=${text}`;
    window.open(waUrl, '_blank');
  }

  setupSocketListeners() {
    // 1. Order Assigned Socket Event
    const orderAssignedSub = this.socketService.onEvent('order_assigned').subscribe({
      next: (data) => {
        console.log('Realtime socket event: order_assigned received', data);
        Swal.fire({
          icon: 'info',
          title: 'New Order Assigned!',
          text: data.message || 'You have been assigned a new delivery task.',
          timer: 3500,
          showConfirmButton: true
        });
        this.loadAllData();
      }
    });

    // 2. Order Cancelled Socket Event
    const orderCancelledSub = this.socketService.onEvent('order_cancelled').subscribe({
      next: (data) => {
        console.log('Realtime socket event: order_cancelled received', data);
        Swal.fire({
          icon: 'warning',
          title: 'Order Cancelled by Admin ⚠️',
          text: data.message || `Order #${data.orderNumber} has been cancelled by Admin.`,
          showConfirmButton: true
        });
        this.loadAllData();
      }
    });

    // 3. Pickup Assigned Socket Event
    const pickupAssignedSub = this.socketService.onEvent('pickup_assigned').subscribe({
      next: (data) => {
        console.log('Realtime socket event: pickup_assigned received', data);
        Swal.fire({
          icon: 'info',
          title: 'New Pickup Assigned! 📦',
          text: data.message || 'You have been assigned a new reverse pickup task.',
          timer: 3500,
          showConfirmButton: true
        });
        this.loadAllData();
      }
    });

    // 4. PayU Doorstep Payment Received Socket Event
    const paymentReceivedSub = this.socketService.onEvent('order_payment_received').subscribe({
      next: (data) => {
        console.log('Realtime socket event: order_payment_received', data);
        if (data && data.orderId) {
          const target = this.tasks.find(o => o.id === data.orderId);
          if (target) {
            target.is_paid = 1;
            target.payment_status = 'PAID';
            target.payment_method = 'PAYU';
            target.finalMode = 'ONLINE';
          }
          Swal.fire({
            icon: 'success',
            title: 'Payment Received! 🎉',
            text: `₹${data.amount || ''} paid successfully via PayU for Order #${data.orderId}.`,
            timer: 4500,
            showConfirmButton: true
          });
          this.loadStats();
        }
      }
    });

    // 5. Warehouse Pickup Handshake Verified Socket Event
    const pickupVerifiedSub = this.socketService.onEvent('order_pickup_verified').subscribe({
      next: (data) => {
        console.log('Realtime socket event: order_pickup_verified received', data);
        Swal.fire({
          icon: 'success',
          title: 'Warehouse Handshake Verified! 📦✅',
          text: data.message || 'Items have been verified and handed over. You can now start the delivery trip!',
          timer: 4000,
          showConfirmButton: true
        });
        this.loadTasksSilent();
      }
    });

    this.socketSubscriptions.push(orderAssignedSub, orderCancelledSub, pickupAssignedSub, paymentReceivedSub, pickupVerifiedSub);
  }

  startAutoRefresh() {
    // Periodically poll active tasks and pickups every 10 seconds to auto-update
    this.autoRefreshTimer = setInterval(() => {
      this.loadTasksSilent();
      this.loadStats();
      this.loadPickupTasksSilent();
    }, 10000);
  }

  ngOnDestroy(): void {
    if (this.autoRefreshTimer) {
      clearInterval(this.autoRefreshTimer);
    }
    this.socketSubscriptions.forEach(sub => sub.unsubscribe());
  }

  // 2. Fetching Logic
  loadAllData() {
    this.isLoading = true;
    this.loadStats();
    this.loadTasks();
    this.loadPickupTasks();
  }

  loadPickupTasks() {
    this.deliveryService.getPickupTasks().subscribe({
      next: (res) => {
        const fetchedTasks = res.data || [];
        this.pickupTasks = fetchedTasks.map((req: any) => {
          const existing = this.pickupTasks.find(p => (p.request_id && p.request_id === req.request_id) || (p.id && p.id === req.id));
          return {
            ...req,
            previewImage: existing ? existing.previewImage : null,
            pickupProofBase64: existing ? existing.pickupProofBase64 : null,
            isSubmitting: false
          };
        });
      },
      error: (err) => console.error('Pickup tasks error:', err)
    });
  }

  loadPickupTasksSilent() {
    this.deliveryService.getPickupTasks().subscribe({
      next: (res) => {
        const fetchedTasks = res.data || [];
        this.pickupTasks = fetchedTasks.map((req: any) => {
          const existing = this.pickupTasks.find(p => (p.request_id && p.request_id === req.request_id) || (p.id && p.id === req.id));
          return {
            ...req,
            previewImage: existing ? existing.previewImage : null,
            pickupProofBase64: existing ? existing.pickupProofBase64 : null,
            isSubmitting: existing ? existing.isSubmitting : false
          };
        });
      },
      error: (err) => console.error('Pickup tasks silent error:', err)
    });
  }

  onCaptureProof(event: any, task: any) {
    const file = event.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      Swal.fire('Invalid File', 'Please select or capture a valid image file.', 'warning');
      return;
    }

    const reader = new FileReader();
    reader.onload = (e: any) => {
      task.previewImage = e.target.result;
      task.pickupProofBase64 = e.target.result;
    };
    reader.readAsDataURL(file);
  }

  removeProofImage(task: any) {
    task.previewImage = null;
    task.pickupProofBase64 = null;
  }

  isItemCollected(task: any): boolean {
    if (!task) return false;
    if (task.picked_up_at) return true;
    const s = (task.request_status || task.status || '').toUpperCase();
    return ['PICKED_UP', 'IN_TRANSIT_TO_HUB', 'REPLACEMENT_INITIATED'].includes(s);
  }

  completePickup(task: any) {
    if (!task.pickupProofBase64) {
      Swal.fire({
        icon: 'warning',
        title: 'Product Photo Required 📷',
        text: 'Please take or upload a photo of the product at the doorstep before confirming pickup.'
      });
      return;
    }

    Swal.fire({
      title: 'Confirm Item Pickup? 📦',
      text: `Have you verified the item "${task.product_name || 'return product'}" and captured the proof photo?`,
      icon: 'question',
      showCancelButton: true,
      confirmButtonColor: '#10b981',
      cancelButtonColor: '#64748b',
      confirmButtonText: 'Yes, Confirm Pickup',
      cancelButtonText: 'Cancel'
    }).then((result) => {
      if (result.isConfirmed) {
        task.isSubmitting = true;
        this.deliveryService.completeReversePickup(task.request_id, task.pickupProofBase64).subscribe({
          next: (res) => {
            task.isSubmitting = false;
            // Transition immediately to in-transit handover state
            task.request_status = 'IN_TRANSIT_TO_HUB';
            task.status = 'IN_TRANSIT_TO_HUB';
            task.picked_up_at = new Date().toISOString();

            Swal.fire({
              icon: 'success',
              title: 'Pickup Completed! 📦',
              text: 'Item collected with proof. Please return item to Hub/Merchant.',
              confirmButtonColor: '#16a34a'
            });
            this.loadAllData();
          },
          error: (err) => {
            task.isSubmitting = false;
            if (err.error?.alreadyCompleted) {
              this.pickupTasks = this.pickupTasks.filter(p => p.request_id !== task.request_id);
              Swal.fire({
                icon: 'info',
                title: 'Already Picked Up',
                text: err.error.message || 'This item has already been marked as picked up.'
              });
              this.loadAllData();
            } else {
              Swal.fire({
                icon: 'error',
                title: 'Pickup Failed',
                text: err.error?.message || 'Unable to complete pickup. Please try again.'
              });
            }
          }
        });
      }
    });
  }

  loadStats() {
    this.deliveryService.getStats().subscribe({
      next: (res) => (this.stats = res.data || this.stats),
      error: (err) => console.error('Stats Error:', err)
    });
  }

  loadTasks() {
    this.deliveryService.getMyTasks().subscribe({
      next: (res) => {
        // Map the API data to include local UI state flags
        this.tasks = (res.data || []).map((order: any) => {
          const isPaid = (order.is_paid === 1 || order.payment_status === 'PAID' || order.payment_status === 'COMPLETED');
          const isOtpVerified = Boolean(order.delivery_otp_verified === 1 || order.delivery_otp_verified === true);
          const isOtpRequested = isOtpVerified || Boolean(order.delivery_otp_sent === 1 || order.delivery_otp_sent === true);
          return {
            ...order,
            is_paid: isPaid ? 1 : 0,
            inputOtp: '',
            finalMode: isPaid ? 'ONLINE' : (order.payment_method === 'COD' ? 'COD' : 'ONLINE'), 
            isOtpRequested, 
            isOtpVerified   
          };
        });
        this.isLoading = false;
      },
      error: (err) => {
        this.isLoading = false;
        console.error('Tasks Error:', err);
      }
    });
  }

  loadTasksSilent() {
    this.deliveryService.getMyTasks().subscribe({
      next: (res) => {
        const fetchedOrders = res.data || [];
        // Preserve local state (inputOtp, isOtpRequested, isOtpVerified) if order still exists
        this.tasks = fetchedOrders.map((newOrder: any) => {
          const existing = this.tasks.find(t => t.id === newOrder.id);
          const isPaid = (newOrder.is_paid === 1 || newOrder.payment_status === 'PAID' || newOrder.payment_status === 'COMPLETED' || (existing && existing.is_paid === 1));
          const isOtpVerified = Boolean(newOrder.delivery_otp_verified === 1 || newOrder.delivery_otp_verified === true) || Boolean(existing && existing.isOtpVerified);
          const isOtpRequested = isOtpVerified || Boolean(newOrder.delivery_otp_sent === 1 || newOrder.delivery_otp_sent === true) || Boolean(existing && existing.isOtpRequested);
          return {
            ...newOrder,
            is_paid: isPaid ? 1 : 0,
            payment_status: isPaid ? 'PAID' : newOrder.payment_status,
            inputOtp: existing ? existing.inputOtp : '',
            finalMode: existing ? existing.finalMode : (isPaid ? 'ONLINE' : 'COD'),
            isOtpRequested,
            isOtpVerified,
            otpCooldown: existing ? (existing.otpCooldown || 0) : 0
          };
        });
      },
      error: (err) => console.error('Silent refresh tasks error:', err)
    });
  }

  // 3. UI Interactions
  toggleSidebar() {
    this.isSidebarOpen = !this.isSidebarOpen;
  }

  handleCancellationError(err: any) {
    const errorMsg = err.error?.message || 'Action failed.';
    Swal.fire('Order Cancelled / Error', errorMsg, 'error');
    this.loadAllData();
  }

  // PHASE 1: Notified Trip Start
  startOrder(order: any) {
    if (order.assignment_status === 'PENDING_ACCEPTANCE') {
      Swal.fire('Accept Task First', 'Please accept the assigned task before starting delivery.', 'warning');
      return;
    }
    if (!order.all_picked_up && order.pickup_status !== 'PICKED_UP') {
      Swal.fire({
        icon: 'warning',
        title: 'Pickup Handshake Pending 📦',
        text: 'Please visit the warehouse/merchant and show your Pickup OTP to verify and collect the parcel before starting the delivery trip.'
      });
      return;
    }

    this.deliveryService.startDelivery(order.id).subscribe({
      next: () => {
        order.order_status = 'OUT_FOR_DELIVERY';
        Swal.fire({ icon: 'success', title: 'Trip Started', text: 'On my way to customer doorstep!', timer: 1500, showConfirmButton: false });
      },
      error: (err) => this.handleCancellationError(err)
    });
  }

  // ACCEPT ASSIGNED TASK
  acceptTask(order: any) {
    order.isAccepting = true;
    this.deliveryService.acceptAssignment(order.id).subscribe({
      next: (res) => {
        order.isAccepting = false;
        order.assignment_status = 'ACCEPTED';
        Swal.fire({
          icon: 'success',
          title: 'Task Accepted! 🚀',
          text: 'Please visit the warehouse/store to collect the parcel with the Pickup OTP shown.',
          confirmButtonColor: '#16a34a'
        });
        this.loadTasksSilent();
      },
      error: (err) => {
        order.isAccepting = false;
        Swal.fire('Error', err.error?.message || 'Failed to accept task.', 'error');
      }
    });
  }

  // REJECT ASSIGNED TASK
  rejectTask(order: any) {
    Swal.fire({
      title: 'Reject Assignment?',
      text: "This order will return to the Admin pool for reassignment.",
      icon: 'warning',
      input: 'select',
      inputOptions: {
        'Too far from current location': 'Too far from current location',
        'Vehicle breakdown / issue': 'Vehicle breakdown / issue',
        'Shift ending / off duty': 'Shift ending / off duty',
        'Too many active deliveries': 'Too many active deliveries',
        'Other reason': 'Other reason...'
      },
      inputPlaceholder: 'Select rejection reason',
      showCancelButton: true,
      confirmButtonColor: '#ef4444',
      cancelButtonColor: '#64748b',
      confirmButtonText: 'Yes, Reject Task'
    }).then((result) => {
      if (result.isConfirmed && result.value) {
        order.isRejecting = true;
        this.deliveryService.rejectAssignment(order.id, result.value).subscribe({
          next: (res) => {
            order.isRejecting = false;
            Swal.fire('Returned to Admin', res.message || 'Task rejected successfully.', 'success');
            this.loadAllData();
          },
          error: (err) => {
            order.isRejecting = false;
            Swal.fire('Error', err.error?.message || 'Failed to reject task.', 'error');
          }
        });
      }
    });
  }

  // PHASE 2: Reached and sending / resending OTP
  sendOTP(order: any, isResend: boolean = false) {
    if (order.isSendingOtp || (isResend && order.otpCooldown > 0)) return;
    order.isSendingOtp = true;
    this.deliveryService.sendOTP(order.id, isResend).subscribe({
      next: (res) => {
        order.isSendingOtp = false;
        order.isOtpRequested = true;
        order.isOtpVerified = false;
        if (isResend) {
          order.inputOtp = '';
        }
        order.otpCooldown = 30;
        const timerId = setInterval(() => {
          if (order.otpCooldown > 0) {
            order.otpCooldown -= 1;
          } else {
            clearInterval(timerId);
          }
        }, 1000);
        Swal.fire(
          isResend ? 'OTP Resent' : 'OTP Sent',
          res?.message || 'The 6-digit code was sent to the customer.',
          'info'
        );
      },
      error: (err) => {
        order.isSendingOtp = false;
        this.handleCancellationError(err);
      }
    });
  }

  // PHASE 3: OTP Verification
  onVerifyOtp(order: any) {
    if (order.isVerifyingOtp) return;
    if (!order.inputOtp || order.inputOtp.length !== 6) {
      Swal.fire('Required', 'Please enter a valid 6-digit OTP.', 'warning');
      return;
    }

    order.isVerifyingOtp = true;
    this.deliveryService.verifyOTP(order.id, order.inputOtp).subscribe({
      next: (res) => {
        order.isVerifyingOtp = false;
        order.isOtpVerified = true;
        order.isOtpRequested = true;
        order.delivery_otp_verified = 1;
        Swal.fire({ icon: 'success', title: 'Verified', text: 'OTP correct. Proceed to payment.', timer: 1500, showConfirmButton: false });
      },
      error: (err) => {
        order.isVerifyingOtp = false;
        this.handleCancellationError(err);
      }
    });
  }

  // PHASE 4: Payment and Final Completion
  onComplete(order: any) {
    const finalMode = (order.is_paid === 1 || order.payment_status === 'PAID') 
      ? (order.payment_method || 'PAYU') 
      : (order.finalMode || 'COD');
    this.deliveryService.completeDelivery(order.id, finalMode).subscribe({
      next: () => {
        Swal.fire('Delivered!', 'Order closed successfully.', 'success');
        this.loadAllData(); // Refresh list and stats
      },
      error: (err) => this.handleCancellationError(err)
    });
  }

  // Cancel / Reject Assignment
  cancelOrder(order: any) {
    Swal.fire({
      title: 'Reject Assignment?',
      text: "Order will return to Admin pool.",
      icon: 'warning',
      input: 'text',
      inputPlaceholder: 'Reason for cancellation',
      showCancelButton: true,
      confirmButtonColor: '#d33',
      confirmButtonText: 'Yes, Return'
    }).then((result) => {
      if (result.isConfirmed) {
        this.deliveryService.cancelAssignment(order.id, result.value).subscribe({
          next: (res) => {
            Swal.fire('Returned', res.message, 'success');
            this.loadAllData();
          },
          error: (err) => Swal.fire('Error', err.error?.message, 'error')
        });
      }
    });
  }

  logout() {
    this.deliveryService.logout();
    this.router.navigate(['/login']);
  }
}