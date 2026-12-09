// File: kode/bank-data/src/main/java/com/example/belajar/bankdata/service/BankingQueryService.java
package com.example.belajar.bankdata.service;

import com.example.belajar.bankdata.domain.Account;
import com.example.belajar.bankdata.domain.AccountStatus;
import com.example.belajar.bankdata.domain.Branch;
import com.example.belajar.bankdata.domain.Customer;
import com.example.belajar.bankdata.repository.AccountEntryRepository;
import com.example.belajar.bankdata.repository.AccountRepository;
import com.example.belajar.bankdata.repository.BranchActivityQuery;
import com.example.belajar.bankdata.repository.BranchActivityRow;
import com.example.belajar.bankdata.repository.BranchRepository;
import com.example.belajar.bankdata.repository.CustomerRepository;
import com.example.belajar.bankdata.repository.EntryView;
import com.example.belajar.bankdata.repository.ReportSort;
import com.example.belajar.bankdata.repository.SortDirection;
import com.example.belajar.bankdata.web.BranchAccountItem;
import com.example.belajar.bankdata.web.CustomerDetailResponse;
import com.example.belajar.bankdata.web.PageResponse;
import java.time.ZoneId;
import java.util.List;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

// Semua DTO dibentuk di dalam transaksi, selagi persistence context masih terbuka.
@Service
@Transactional(readOnly = true)
public class BankingQueryService {

    private final AccountRepository accountRepository;
    private final AccountEntryRepository entryRepository;
    private final BranchRepository branchRepository;
    private final CustomerRepository customerRepository;
    private final BranchActivityQuery branchActivityQuery;

    public BankingQueryService(
            AccountRepository accountRepository,
            AccountEntryRepository entryRepository,
            BranchRepository branchRepository,
            CustomerRepository customerRepository,
            BranchActivityQuery branchActivityQuery) {
        this.accountRepository = accountRepository;
        this.entryRepository = entryRepository;
        this.branchRepository = branchRepository;
        this.customerRepository = customerRepository;
        this.branchActivityQuery = branchActivityQuery;
    }

    public PageResponse<BranchAccountItem> listActiveAccounts(long branchId, int page, int size) {
        requireBranch(branchId);
        Page<Account> accounts = accountRepository.findPageByBranch(
                branchId, AccountStatus.ACTIVE, PageRequest.of(page, size, Sort.by("accountNumber")));
        // customer sudah ikut di fetch join; services dimuat sekaligus untuk satu halaman berkat @BatchSize.
        return PageResponse.from(accounts.map(BranchAccountItem::from));
    }

    public PageResponse<EntryView> accountHistory(String accountNumber, DateRange range, int page, int size) {
        Account account = accountRepository.findWithBranchByAccountNumber(accountNumber)
                .orElseThrow(() -> new AccountNotFoundException(accountNumber));
        ZoneId zone = ZoneId.of(account.getBranch().getTimezone());
        Page<EntryView> entries = entryRepository.findHistory(
                account.getId(), range.startInstant(zone), range.endExclusiveInstant(zone), PageRequest.of(page, size));
        return PageResponse.from(entries);
    }

    public CustomerDetailResponse customerDetail(String cifNumber) {
        Customer customer = customerRepository.findWithAccountsByCifNumber(cifNumber)
                .orElseThrow(() -> new CustomerNotFoundException(cifNumber));
        // Mengisi contacts pada instance yang sama di persistence context.
        customerRepository.fetchContacts(customer.getId());
        return CustomerDetailResponse.from(customer);
    }

    public List<BranchActivityRow> branchActivity(
            long branchId, DateRange range, ReportSort sort, SortDirection direction, int limit) {
        ZoneId zone = ZoneId.of(requireBranch(branchId).getTimezone());
        return branchActivityQuery.find(
                branchId, range.startInstant(zone), range.endExclusiveInstant(zone), sort, direction, limit);
    }

    private Branch requireBranch(long branchId) {
        return branchRepository.findById(branchId).orElseThrow(() -> new BranchNotFoundException(branchId));
    }
}
