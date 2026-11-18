using Microsoft.EntityFrameworkCore;
using Tomteplan.Core;

namespace Tomteplan.Infrastructure;

/// <summary>
/// There is no sign-in yet: every request is the one built-in anonymous user, and everything is saved
/// under it. Rows still carry an owner, so real accounts can be added later by replacing this class.
/// </summary>
public sealed class AnonymousCurrentUser(TomteplanDbContext db) : ICurrentUser
{
    public const string AnonymousId = "anonymous";

    public async Task<User> GetAsync(CancellationToken ct = default)
    {
        var user = await db.Users.FirstOrDefaultAsync(u => u.Id == AnonymousId, ct);
        if (user is not null) return user;
        user = new User { Id = AnonymousId, Name = "Anonymous", Anonymous = true, CreatedAt = DateTime.UtcNow };
        db.Users.Add(user);
        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException)
        {
            // another request created it first
            db.Entry(user).State = EntityState.Detached;
            user = await db.Users.FirstAsync(u => u.Id == AnonymousId, ct);
        }
        return user;
    }
}
