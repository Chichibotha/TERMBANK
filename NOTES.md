# TermBank: design notes and demo script

## Design decisions (pick one to explain to your mentor)

1. **Account ids come from a counter that only goes up** (`nextAccountId` in `bank.js`), never from the number of accounts. Closing an account therefore never frees its id for reuse, and the counter is saved with the data.
2. **The balance is a private field** (`#balance` in `accounts.js`) with a getter and no setter. Only `deposit`, `withdraw` and `reverse` can change it, and every change is recorded in the history in the same place (`#record`).
3. **One command table, one place for errors.** `commands.js` holds every command with its usage and argument counts. Handlers throw a friendly `UserError`, and `runCommand` is the only place that catches it. Anything else that is thrown is treated as a bug and shown as a generic message, so the terminal never crashes.
4. **The savings fee lives in the account, not the command.** `Account.withdrawalFee` returns 0, and `SavingsAccount` overrides it to 10. `withdraw` is written once and the command never checks the account type.
5. **A reversal undoes a whole operation.** A savings withdrawal records two entries (the withdrawal and the fee) that share a `group`, so `reverse` undoes both. Originals stay in the history, marked `reversed`, and the new reversal entry says which entries it corrects. A reversal can't be reversed. A transfer can't be reversed from one side, because that would leave the other account out of step.
6. **Transfers re-check at the moment they complete.** `withdraw` runs its funds check when the 3-second approval ends, so a balance that changed during the wait can't be overdrawn, and a closed account cancels the transfer.
7. **Who is on duty is hidden in `session.js`.** `currentTeller` is a module variable that no other file can import or assign. Only `login()` and `logout()` change it. The "must be logged in" check is in the dispatcher once, with `help` and `login` as the only exceptions.
8. **Data is saved as JSON** after every command, in browser storage and, if the teller used `save-file`, in a real `.json` file. `toJSON()` and `Account.fromData()` handle the private fields. Loading checks everything first, so a bad file changes nothing.
9. **Exchange rates are cached for an hour.** The service updates once a day and asks callers to request about once an hour. Two commands at the same moment share one download.

## Known limits

- A multi-word name needs quotes: `create-account "John Doe"`. Without quotes the last word is read as the account type, because `create-account Amina kids` has to be refused as an invalid type. (`create-account John Doe savings` still works, since `savings` is a valid type.)
- A transfer still waiting for approval when a teller logs out isn't in that teller's printed summary. It is recorded on that shift when it completes.
- `save-file` and `load-file` need Chrome or Edge. Everything else works in any modern browser.
- Logins are not saved, so a page reload ends the shift.

## Demo script (about 3 minutes)

Open with Live Server, then type:

1. `login T01`
2. `create-account "Amina Otieno" savings`
3. `create-account Brian`
4. `deposit 1001 25000` (receipt)
5. `withdraw 1001 90000` (the graceful failure: a friendly message, nothing changes)
6. `transfer 1001 1002 15000` (**the wow moment**: "pending manager approval...")
7. While it waits: `find amina`, then `list-accounts` (the terminal keeps working)
8. After 3 seconds the transfer receipt appears. Then `exchange 5000 usd`
9. `history 1001`, then press the up arrow to show command recall
10. `logout` (end-of-shift summary)
