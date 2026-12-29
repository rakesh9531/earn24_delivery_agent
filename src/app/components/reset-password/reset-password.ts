import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import Swal from 'sweetalert2';
import { DeliveryService } from '../../services/delivery';

@Component({
  selector: 'app-reset-password',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './reset-password.html',
  styleUrl: '../login/login.css'
})
export class ResetPasswordComponent implements OnInit {
  token = '';
  newPassword = '';
  confirmPassword = '';
  showNewPassword = false;
  showConfirmPassword = false;
  isLoading = false;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private deliveryService: DeliveryService
  ) {}

  ngOnInit(): void {
    this.token = this.route.snapshot.queryParamMap.get('token') || '';
  }

  onChangePassword(): void {
    if (!this.token) {
      Swal.fire('Invalid Link', 'Password reset token is missing.', 'error');
      return;
    }
    if (!this.newPassword || this.newPassword.length < 6) {
      Swal.fire('Weak Password', 'Please enter a password with at least 6 characters.', 'warning');
      return;
    }
    if (this.newPassword !== this.confirmPassword) {
      Swal.fire('Mismatch', 'New password and re-entered password do not match.', 'warning');
      return;
    }

    this.isLoading = true;
    this.deliveryService
      .resetPasswordWithLink({
        token: this.token,
        newPassword: this.newPassword,
        confirmPassword: this.confirmPassword,
      })
      .subscribe({
        next: (res) => {
          this.isLoading = false;
          if (res.status) {
            Swal.fire({
              icon: 'success',
              title: 'Password Changed',
              text: res.message || 'Your password has been updated. Confirmation email sent.',
              confirmButtonText: 'Go to Login',
            }).then(() => {
              this.router.navigate(['/login']);
            });
          } else {
            Swal.fire('Failed', res.message || 'Could not reset password.', 'error');
          }
        },
        error: (err) => {
          this.isLoading = false;
          Swal.fire('Error', err.error?.message || 'Reset link is invalid or expired.', 'error');
        },
      });
  }
}
