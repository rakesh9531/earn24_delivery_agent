import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { DeliveryService } from '../../services/delivery';
import Swal from 'sweetalert2';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './login.html',
  styleUrl: './login.css'
})
export class LoginComponent {
  loginData = {
    phoneNumber: '',
    password: ''
  };
  forgotData = {
    email: '',
    mobileNumber: ''
  };
  isLoading = false;
  isForgotMode = false;
  isForgotLoading = false;

  constructor(
    private deliveryService: DeliveryService,
    private router: Router
  ) {}

  openForgotView() {
    this.isForgotMode = true;
    this.forgotData.mobileNumber = this.loginData.phoneNumber || '';
  }

  closeForgotView() {
    this.isForgotMode = false;
  }

  onRequestVerification() {
    const email = (this.forgotData.email || '').trim();
    const mobile = (this.forgotData.mobileNumber || '').replace(/\D/g, '');
    if (!email || !/^[0-9]{10}$/.test(mobile)) {
      Swal.fire('Required', 'Please enter a valid registered Email and 10-digit Mobile Number.', 'warning');
      return;
    }

    this.isForgotLoading = true;
    this.deliveryService.requestPasswordResetLink({
      email,
      mobileNumber: mobile,
      panelUrl: window.location.origin
    }).subscribe({
      next: (res) => {
        this.isForgotLoading = false;
        if (res.status) {
          Swal.fire(
            'Verification Link Sent',
            res.message || 'Verification link has been sent to your registered email. Click the link to set a new password.',
            'success'
          );
          this.isForgotMode = false;
        } else {
          Swal.fire('Failed', res.message || 'Could not send verification request.', 'error');
        }
      },
      error: (err) => {
        this.isForgotLoading = false;
        Swal.fire('Error', err.error?.message || 'Account verification failed.', 'error');
      }
    });
  }

  onLogin() {
    if (!this.loginData.phoneNumber || !this.loginData.password) {
      Swal.fire('Error', 'Please enter both phone number and password', 'warning');
      return;
    }

    this.isLoading = true;
    this.deliveryService.login(this.loginData).subscribe({
      next: (res) => {
        this.isLoading = false;
        if (res.status) {
          localStorage.setItem('agent_token', res.token);
          localStorage.setItem('agent_data', JSON.stringify(res.agent));
          
          Swal.fire({
            icon: 'success',
            title: 'Welcome!',
            text: `Logged in as ${res.agent.name}`,
            timer: 2000,
            showConfirmButton: false
          });

          this.router.navigate(['/dashboard']);
        }
      },
      error: (err) => {
        this.isLoading = false;
        Swal.fire('Login Failed', err.error?.message || 'Invalid credentials', 'error');
      }
    });
  }
}