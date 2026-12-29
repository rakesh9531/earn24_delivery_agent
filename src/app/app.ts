import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterOutlet, RouterModule, Router, NavigationEnd } from '@angular/router';
import { DeliveryService } from './services/delivery';
import { SocketService } from './services/socket.service';
import { filter } from 'rxjs';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, RouterOutlet, RouterModule],
  templateUrl: './app.html',
  styleUrl: './components/dashboard/dashboard.css' 
})
export class AppComponent implements OnInit {
  isSidebarOpen = false;
  agentName = '';
  agentID = '';
  showSidebar = false;

  constructor(
    private deliveryService: DeliveryService, 
    private router: Router,
    private socketService: SocketService
  ) {
    this.router.events.pipe(filter(event => event instanceof NavigationEnd)).subscribe((event: any) => {
      const url = event.urlAfterRedirects || event.url || '';
      this.showSidebar = !url.includes('/login') && !url.includes('/reset-password') && url !== '/';
      if (this.showSidebar) {
        const data = JSON.parse(localStorage.getItem('agent_data') || '{}');
        this.agentName = data.name || 'Agent';
        this.agentID = data.id ? `ID: AG-${data.id}` : '';
        if (data.id) {
          this.socketService.joinRoom(`agent_${data.id}`);
        }
      }
    });
  }

  ngOnInit() {}
  toggleSidebar() { this.isSidebarOpen = !this.isSidebarOpen; }
  logout() { this.deliveryService.logout(); this.isSidebarOpen = false; this.router.navigate(['/login']); }
}